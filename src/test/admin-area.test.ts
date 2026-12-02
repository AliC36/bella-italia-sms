import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const authUrl = "https://example.test/webhook/auth";
const campaignUrl = "https://example.test/webhook/campaign";
const sessionKey = "bella-italia-admin-session";

type Session = { get: () => { token: string; expiresAt: number } | null; go: (url: string) => void };
type AdminWindow = Window & { BELLA_ITALIA_ADMIN_CONFIG?: Record<string, unknown>; BellaItaliaSession?: Session };
const adminWindow = window as AdminWindow;

function reply(status: number, body: unknown) {
  return { status, ok: status >= 200 && status < 300, json: async () => body };
}

beforeEach(() => {
  sessionStorage.clear();
  window.location.hash = "";
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe.each(["public", "docs"])("%s admin area", (folder) => {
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

  it("configures the production admin webhooks", () => {
    new Function(read("config.js"))();
    expect(adminWindow.BELLA_ITALIA_ADMIN_CONFIG).toMatchObject({
      AUTH_WEBHOOK_URL: "https://calp.app.n8n.cloud/webhook/bella-italia-admin-login",
      CAMPAIGN_WEBHOOK_URL: "https://calp.app.n8n.cloud/webhook/bella-italia-admin-campaign",
    });
    expect(read("index.html")).toContain('type="password"');
    expect(readFileSync(`${folder}/index.html`, "utf8")).toContain('href="admin/index.html"');
  });

  describe("login", () => {
    async function submit(pin: string) {
      el<HTMLInputElement>("#pin").value = pin;
      el<HTMLFormElement>("#login-form").dispatchEvent(new Event("submit", { cancelable: true }));
      await vi.waitFor(() => expect(el<HTMLButtonElement>('button[type="submit"]').disabled).toBe(false));
    }

    it("sends nothing and grants no access while the webhook is not configured", async () => {
      const fetchMock = vi.fn();
      vi.stubGlobal("fetch", fetchMock);
      const { session, go } = load("index.html", "login.js", { AUTH_WEBHOOK_URL: "" });
      await submit("1234");
      expect(fetchMock).not.toHaveBeenCalled();
      expect(el("#login-error").hidden).toBe(false);
      expect(session.get()).toBeNull();
      expect(go).not.toHaveBeenCalled();
    });

    it("grants access only after the backend confirms the PIN with a token", async () => {
      const fetchMock = vi.fn().mockResolvedValue(reply(200, { success: true, token: "tok-1", expiresIn: 600 }));
      vi.stubGlobal("fetch", fetchMock);
      const { session, go } = load("index.html", "login.js", { AUTH_WEBHOOK_URL: authUrl, SESSION_MAX_MINUTES: 30 });
      await submit("1234");
      expect(fetchMock).toHaveBeenCalledWith(authUrl, expect.objectContaining({
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pin: "1234" }),
      }));
      expect(go).toHaveBeenCalledWith("dashboard.html");
      expect(session.get()?.token).toBe("tok-1");
      expect(sessionStorage.getItem(sessionKey)).not.toContain("1234");
      expect(el<HTMLInputElement>("#pin").value).toBe("");
    });

    it("shows an error for a wrong PIN", async () => {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reply(401, { success: false })));
      const { session, go } = load("index.html", "login.js", { AUTH_WEBHOOK_URL: authUrl });
      await submit("0000");
      expect(el("#login-error").hidden).toBe(false);
      expect(session.get()).toBeNull();
      expect(go).not.toHaveBeenCalled();
    });

    it("denies access and allows another attempt after HTTP 429", async () => {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reply(429, { success: false })));
      const { session, go } = load("index.html", "login.js", { AUTH_WEBHOOK_URL: authUrl });
      await submit("0000");
      expect(session.get()).toBeNull();
      expect(go).not.toHaveBeenCalled();
      expect(sessionStorage.getItem(sessionKey)).toBeNull();
      expect(el<HTMLButtonElement>('button[type="submit"]').disabled).toBe(false);
    });

    it.each([
      ["200 without a token", reply(200, { success: true })],
      ["200 without success", reply(200, { token: "tok-1" })],
      ["a server error", reply(500, { success: true, token: "tok-1" })],
      ["a broken body", { status: 200, ok: true, json: async () => { throw new Error("invalid json"); } }],
    ])("refuses access for %s", async (_label, body) => {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(body));
      const { session, go } = load("index.html", "login.js", { AUTH_WEBHOOK_URL: authUrl });
      await submit("1234");
      expect(session.get()).toBeNull();
      expect(go).not.toHaveBeenCalled();
      expect(el("#login-error").hidden).toBe(false);
    });
  });

  describe("session", () => {
    it("expires at the backend's time, capped by the configured maximum", () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-01-01T12:00:00Z"));
      adminWindow.BELLA_ITALIA_ADMIN_CONFIG = { SESSION_MAX_MINUTES: 30 };
      new Function(read("session.js"))();
      const session = adminWindow.BellaItaliaSession as Session & { start: (d: unknown) => { expiresAt: number } };
      expect(session.start({ token: "t", expiresIn: 600 }).expiresAt).toBe(Date.now() + 600_000);
      expect(session.start({ token: "t", expiresIn: 86_400 }).expiresAt).toBe(Date.now() + 30 * 60_000);
      vi.setSystemTime(new Date("2026-01-01T12:30:01Z"));
      expect(session.get()).toBeNull();
      expect(sessionStorage.getItem(sessionKey)).toBeNull();
    });
  });

  describe("dashboard", () => {
    function open(config: Record<string, unknown> = { CAMPAIGN_WEBHOOK_URL: campaignUrl }) {
      sessionStorage.setItem(sessionKey, JSON.stringify({ token: "tok-1", expiresAt: Date.now() + 600_000 }));
      return load("dashboard.html", "dashboard.js", config);
    }
    function fill() {
      el<HTMLInputElement>("#betreff").value = "Sommerabend";
      el<HTMLTextAreaElement>("#nachricht").value = "Wir laden dich ein.";
      el("#nachricht").dispatchEvent(new Event("input"));
    }
    async function send() {
      el<HTMLFormElement>("#campaign-form").dispatchEvent(new Event("submit", { cancelable: true }));
      el("#confirm-send").click();
      await vi.waitFor(() => expect(el<HTMLButtonElement>("#send-button").disabled).toBe(false));
    }

    it("sends visitors without a session back to the login", () => {
      const { go } = load("dashboard.html", "dashboard.js", { CAMPAIGN_WEBHOOK_URL: campaignUrl });
      expect(go).toHaveBeenCalledWith("index.html#abgelaufen");
    });

    it("logs out and clears the session", () => {
      const { session, go } = open();
      el("#logout-button").click();
      expect(session.get()).toBeNull();
      expect(go).toHaveBeenCalledWith("index.html#abgemeldet");
    });

    it("updates the preview and character counter while typing", () => {
      open();
      fill();
      expect(el("#preview-body").textContent).toBe("Wir laden dich ein.");
      expect(el("#nachricht-count").textContent).toBe("19 / 2000");
    });

    it("sends nothing before the confirmation dialog is accepted", () => {
      const fetchMock = vi.fn();
      vi.stubGlobal("fetch", fetchMock);
      open();
      fill();
      el<HTMLFormElement>("#campaign-form").dispatchEvent(new Event("submit", { cancelable: true }));
      expect(el("#confirm-dialog").hasAttribute("open")).toBe(true);
      expect(el("#confirm-dialog").textContent).toContain("Möchtest du diese Kampagne wirklich an alle angemeldeten Empfänger versenden?");
      el("#confirm-cancel").click();
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("sends the campaign with the session token and shows success only after n8n confirms", async () => {
      const fetchMock = vi.fn().mockResolvedValue(reply(200, { success: true }));
      vi.stubGlobal("fetch", fetchMock);
      open();
      fill();
      await send();
      expect(fetchMock).toHaveBeenCalledWith(campaignUrl, expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ token: "tok-1", Betreff: "Sommerabend", Nachricht: "Wir laden dich ein." }),
      }));
      expect(el("#campaign-status").className).toContain("success");
      expect(el<HTMLInputElement>("#betreff").value).toBe("");
    });

    it("submits only the staff-written message without automatic email content", async () => {
      const fetchMock = vi.fn().mockResolvedValue(reply(200, { success: true }));
      vi.stubGlobal("fetch", fetchMock);
      open();
      fill();
      el<HTMLTextAreaElement>("#nachricht").value = "  Am Freitag gibt es Live-Musik.\nWir freuen uns auf dich!  ";
      el("#nachricht").dispatchEvent(new Event("input"));
      await send();
      expect(fetchMock).toHaveBeenCalledWith(campaignUrl, expect.objectContaining({
        body: JSON.stringify({
          token: "tok-1",
          Betreff: "Sommerabend",
          Nachricht: "Am Freitag gibt es Live-Musik.\nWir freuen uns auf dich!",
        }),
      }));
    });

    it.each([
      ["200 without success", reply(200, {})],
      ["a server error", reply(500, { success: true })],
    ])("shows an error and keeps the text for %s", async (_label, body) => {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(body));
      open();
      fill();
      await send();
      expect(el("#campaign-status").className).toContain("error");
      expect(el<HTMLInputElement>("#betreff").value).toBe("Sommerabend");
    });

    it("ends the session when the backend rejects the token", async () => {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reply(401, { success: false })));
      const { session, go } = open();
      fill();
      await send();
      expect(session.get()).toBeNull();
      expect(go).toHaveBeenCalledWith("index.html#abgelaufen");
    });

    it("does not send while the campaign webhook is not configured", () => {
      const fetchMock = vi.fn();
      vi.stubGlobal("fetch", fetchMock);
      open({ CAMPAIGN_WEBHOOK_URL: "" });
      fill();
      el<HTMLFormElement>("#campaign-form").dispatchEvent(new Event("submit", { cancelable: true }));
      expect(el("#confirm-dialog").hasAttribute("open")).toBe(false);
      expect(el("#campaign-status").className).toContain("error");
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });
});
