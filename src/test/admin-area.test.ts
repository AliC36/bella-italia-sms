import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { campaignPreview, gsmSeptets, PUBLIC_WEBSITE_URL, SMS_ADMIN_API } from "@/lib/sms";

const sessionKey = "bella-italia-admin-session";
type StoredSession = { session: string; expiresAt: number };
type Session = { get: () => StoredSession | null; go: (url: string) => void };
type AdminWindow = Window & { BELLA_ITALIA_ADMIN_CONFIG?: Record<string, unknown>; BellaItaliaSession?: Session };
const adminWindow = window as AdminWindow;

function reply(status: number, body: unknown) {
  return { status, ok: status >= 200 && status < 300, json: async () => body };
}
function balanceReply(balance = 10) {
  return reply(200, { ok: true, balance, segments: Math.floor(balance / 0.075) });
}

beforeEach(() => {
  sessionStorage.clear();
  window.location.hash = "";
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe.each(["public", "docs"])("%s SMS admin area", (folder) => {
  const read = (file: string) => readFileSync(`${folder}/admin/${file}`, "utf8");

  function load(page: string, script: string, config: Record<string, unknown>) {
    document.body.innerHTML = read(page).split(/<body[^>]*>/)[1]?.split("</body>")[0] ?? "";
    adminWindow.BELLA_ITALIA_ADMIN_CONFIG = config;
    new Function(read("session.js"))();
    const session = adminWindow.BellaItaliaSession;
    if (!session) throw new Error("Session helper missing");
    const go = vi.fn();
    session.go = go;
    new Function(read(script))();
    return { session, go };
  }

  function el<T extends HTMLElement>(selector: string) {
    const found = document.querySelector<T>(selector);
    if (!found) throw new Error(`Missing ${selector}`);
    return found;
  }

  it("configures only the Admin API and a password field", () => {
    new Function(read("config.js"))();
    expect(adminWindow.BELLA_ITALIA_ADMIN_CONFIG).toMatchObject({ ADMIN_API_URL: SMS_ADMIN_API, PUBLIC_WEBSITE_URL });
    expect(read("index.html")).toContain('id="password"');
    expect(read("index.html")).toContain('type="password"');
    expect(read("dashboard.html")).toContain("TESTMODUS – 1 EMPFÄNGER");
    expect(read("dashboard.html")).toContain("BellaItalia");
    expect(read("dashboard.html")).not.toContain("Betreff");
    expect(read("dashboard.html")).not.toContain("email-preview");
  });

  describe("login", () => {
    async function submit(password: string) {
      el<HTMLInputElement>("#password").value = password;
      el<HTMLFormElement>("#login-form").dispatchEvent(new Event("submit", { cancelable: true }));
      await vi.waitFor(() => expect(el<HTMLButtonElement>('button[type="submit"]').disabled).toBe(false));
    }

    it("sends nothing while the Admin API is not configured", async () => {
      const fetchMock = vi.fn();
      vi.stubGlobal("fetch", fetchMock);
      const { session, go } = load("index.html", "login.js", { ADMIN_API_URL: "" });
      await submit("secret");
      expect(fetchMock).not.toHaveBeenCalled();
      expect(session.get()).toBeNull();
      expect(go).not.toHaveBeenCalled();
    });

    it("grants access only after the backend returns a session and never stores the password", async () => {
      const fetchMock = vi.fn().mockResolvedValue(reply(200, { ok: true, session: "session-1", expiresIn: 600 }));
      vi.stubGlobal("fetch", fetchMock);
      const { session, go } = load("index.html", "login.js", { ADMIN_API_URL: SMS_ADMIN_API, SESSION_MAX_MINUTES: 30 });
      await submit("secret");
      expect(fetchMock).toHaveBeenCalledWith(SMS_ADMIN_API, expect.objectContaining({
        method: "POST", body: JSON.stringify({ action: "login", password: "secret" }),
      }));
      expect(go).toHaveBeenCalledWith("dashboard.html");
      expect(session.get()?.session).toBe("session-1");
      expect(sessionStorage.getItem(sessionKey)).not.toContain("secret");
      expect(el<HTMLInputElement>("#password").value).toBe("");
    });

    it.each([
      ["wrong password", reply(401, { ok: false })],
      ["ok false", reply(200, { ok: false, session: "session-1" })],
      ["missing session", reply(200, { ok: true })],
      ["server error", reply(500, { ok: true, session: "session-1" })],
      ["rate limit", reply(429, { ok: false })],
    ])("denies access for %s", async (_label, body) => {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(body));
      const { session, go } = load("index.html", "login.js", { ADMIN_API_URL: SMS_ADMIN_API });
      await submit("secret");
      expect(session.get()).toBeNull();
      expect(go).not.toHaveBeenCalled();
      expect(el("#login-error").hidden).toBe(false);
    });
  });

  describe("session", () => {
    it("expires at the backend time, capped by the configured maximum", () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-01-01T12:00:00Z"));
      adminWindow.BELLA_ITALIA_ADMIN_CONFIG = { SESSION_MAX_MINUTES: 30 };
      new Function(read("session.js"))();
      const session = adminWindow.BellaItaliaSession as Session & { start: (d: unknown) => StoredSession };
      expect(session.start({ session: "s", expiresIn: 600 }).expiresAt).toBe(Date.now() + 600_000);
      expect(session.start({ session: "s", expiresIn: 86_400 }).expiresAt).toBe(Date.now() + 30 * 60_000);
      vi.setSystemTime(new Date("2026-01-01T12:30:01Z"));
      expect(session.get()).toBeNull();
      expect(sessionStorage.getItem(sessionKey)).toBeNull();
    });
  });

  describe("dashboard", () => {
    function open(config: Record<string, unknown> = { ADMIN_API_URL: SMS_ADMIN_API, PUBLIC_WEBSITE_URL }) {
      sessionStorage.setItem(sessionKey, JSON.stringify({ session: "session-1", expiresAt: Date.now() + 600_000 }));
      return load("dashboard.html", "dashboard.js", config);
    }
    async function fill(text = "Wir laden dich ein.") {
      await vi.waitFor(() => expect(el("#balance-value").textContent).not.toBe("Wird geladen..."));
      el<HTMLTextAreaElement>("#nachricht").value = text;
      el("#nachricht").dispatchEvent(new Event("input"));
    }
    async function send() {
      await vi.waitFor(() => expect(el<HTMLButtonElement>("#send-button").disabled).toBe(false));
      el<HTMLFormElement>("#campaign-form").dispatchEvent(new Event("submit", { cancelable: true }));
      el("#confirm-send").click();
      await vi.waitFor(() => expect(el("#campaign-form").getAttribute("aria-busy")).toBeNull());
    }

    it("sends visitors without a session back to login", () => {
      const { go } = load("dashboard.html", "dashboard.js", { ADMIN_API_URL: SMS_ADMIN_API });
      expect(go).toHaveBeenCalledWith("index.html#abgelaufen");
    });

    it("loads live balance and estimated remaining segments", async () => {
      const fetchMock = vi.fn().mockResolvedValue(balanceReply());
      vi.stubGlobal("fetch", fetchMock);
      open();
      await vi.waitFor(() => expect(el("#balance-value").textContent).toBe("10,000 €"));
      expect(el("#available-segments").textContent).toBe("133");
      expect(fetchMock).toHaveBeenCalledWith(SMS_ADMIN_API, expect.objectContaining({
        body: JSON.stringify({ action: "balance", session: "session-1" }),
      }));
    });

    it("logs out and clears the session", async () => {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(balanceReply()));
      const { session, go } = open();
      el("#logout-button").click();
      expect(session.get()).toBeNull();
      expect(go).toHaveBeenCalledWith("index.html#abgemeldet");
    });

    it("updates the SMS preview and GSM-7 counter including the full public opt-out link", async () => {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(balanceReply()));
      open();
      await fill("Ciao ^ €");
      expect(el("#preview-message").textContent).toBe("Ciao ^ €");
      expect(el("#preview-optout").textContent).toBe(`Info & Abmeldung: ${PUBLIC_WEBSITE_URL}/redeem/?token=0123456789abcdef0123456789abcdef01234567`);
      const expected = gsmSeptets(campaignPreview("Ciao ^ €"));
      expect(el("#nachricht-count").textContent).toBe(`${expected} / 160 GSM-7-Septeten`);
      expect(el("#segment-count").textContent).toBe("1");
      expect(el("#estimated-cost").textContent).toBe("0,075 €");
      expect(el("#remaining-balance").textContent).toBe("9,925 €");
    });

    it("allows exactly 160 septets and disables sending at 161", async () => {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(balanceReply()));
      open();
      await fill("");
      const suffix = `\n\n${el("#preview-optout").textContent}`;
      const suffixLength = gsmSeptets(suffix);
      if (suffixLength === null) throw new Error("Invalid suffix");
      const text = "a".repeat(160 - suffixLength);
      await fill(text);
      expect(el("#nachricht-count").textContent).toBe("160 / 160 GSM-7-Septeten");
      expect(el<HTMLButtonElement>("#send-button").disabled).toBe(false);
      await fill(`${text}a`);
      expect(el("#nachricht-count").textContent).toBe("161 / 160 GSM-7-Septeten");
      expect(el<HTMLButtonElement>("#send-button").disabled).toBe(true);
    });

    it("disables sending for characters outside GSM-7", async () => {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(balanceReply()));
      open();
      await fill("Ciao 😀");
      expect(el("#nachricht-count").textContent).toBe("Nicht GSM-7 / 160 GSM-7-Septeten");
      expect(el<HTMLButtonElement>("#send-button").disabled).toBe(true);
    });

    it("disables sending for insufficient balance", async () => {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(balanceReply(0.05)));
      open();
      await vi.waitFor(() => expect(el("#balance-value").textContent).toBe("0,050 €"));
      await fill("Ciao");
      expect(el<HTMLButtonElement>("#send-button").disabled).toBe(true);
      expect(el("#remaining-balance").textContent).toBe("-0,025 €");
    });

    it("sends no campaign before confirmation", async () => {
      const fetchMock = vi.fn().mockResolvedValue(balanceReply());
      vi.stubGlobal("fetch", fetchMock);
      open();
      await fill();
      el<HTMLFormElement>("#campaign-form").dispatchEvent(new Event("submit", { cancelable: true }));
      expect(el("#confirm-dialog").hasAttribute("open")).toBe(true);
      expect(el("#confirm-dialog").textContent).toContain("einen autorisierten Testempfänger");
      el("#confirm-cancel").click();
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("sends only the staff message and displays actual price, parts and remaining balance", async () => {
      const fetchMock = vi.fn()
        .mockResolvedValueOnce(balanceReply())
        .mockResolvedValueOnce(reply(200, { ok: true, price: 0.075, parts: 1, remainingBalance: 9.925 }));
      vi.stubGlobal("fetch", fetchMock);
      open();
      await fill("  Live-Musik am Freitag.\nWir freuen uns!  ");
      await send();
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(fetchMock).toHaveBeenLastCalledWith(SMS_ADMIN_API, expect.objectContaining({
        body: JSON.stringify({ action: "campaign", session: "session-1", message: "Live-Musik am Freitag.\nWir freuen uns!" }),
      }));
      expect(el("#campaign-status").className).toContain("success");
      expect(el("#campaign-status").textContent).toContain("Preis: 0,075 €");
      expect(el("#campaign-status").textContent).toContain("Teile: 1");
      expect(el("#campaign-status").textContent).toContain("Restguthaben: 9,925 €");
      expect(el("#balance-value").textContent).toBe("9,925 €");
      expect(el<HTMLTextAreaElement>("#nachricht").value).toBe("");
    });

    it("keeps the message and does not retry when campaign returns ok false", async () => {
      const fetchMock = vi.fn()
        .mockResolvedValueOnce(balanceReply())
        .mockResolvedValueOnce(reply(200, { ok: false, error: "test_limit" }));
      vi.stubGlobal("fetch", fetchMock);
      open();
      await fill("Ciao");
      await send();
      expect(el("#campaign-status").className).toContain("error");
      expect(el<HTMLTextAreaElement>("#nachricht").value).toBe("Ciao");
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it("ends the session when the backend rejects it", async () => {
      const fetchMock = vi.fn()
        .mockResolvedValueOnce(balanceReply())
        .mockResolvedValueOnce(reply(401, { ok: false }));
      vi.stubGlobal("fetch", fetchMock);
      const { session, go } = open();
      await fill("Ciao");
      await send();
      expect(session.get()).toBeNull();
      expect(go).toHaveBeenCalledWith("index.html#abgelaufen");
    });
  });
});
