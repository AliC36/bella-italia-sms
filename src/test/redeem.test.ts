import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SMS_VOUCHER_API } from "@/lib/sms";

const config = { VOUCHER_API_URL: SMS_VOUCHER_API };
const redeemedAt = "2026-12-01T18:42:07Z";

type RedeemWindow = Window & { BELLA_ITALIA_REDEEM_CONFIG?: Record<string, unknown> };
const redeemWindow = window as RedeemWindow;

function reply(status: number, body: unknown) {
  return { status, ok: status >= 200 && status < 300, json: async () => body };
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.history.replaceState(null, "", "/");
});

describe.each(["public", "docs"])("%s SMS voucher redemption", (folder) => {
  const read = (file: string) => readFileSync(`${folder}/redeem/${file}`, "utf8");

  function load(search: string, cfg: Record<string, unknown> = config) {
    window.history.replaceState(null, "", `/redeem/${search}`);
    document.body.innerHTML = read("index.html").split(/<body[^>]*>/)[1]?.split("</body>")[0] ?? "";
    redeemWindow.BELLA_ITALIA_REDEEM_CONFIG = cfg;
    new Function(read("redeem.js"))();
  }

  function el<T extends HTMLElement>(selector: string) {
    const found = document.querySelector<T>(selector);
    if (!found) throw new Error(`Missing ${selector}`);
    return found;
  }
  const visible = () => [...document.querySelectorAll<HTMLElement>("[data-view]")].filter((v) => !v.hidden).map((v) => v.dataset["view"]);
  const view = (name: string) => el(`[data-view="${name}"]`);
  const shows = (name: string) => vi.waitFor(() => expect(visible()).toEqual([name]));

  it("uses only the SMS Voucher API", () => {
    new Function(read("config.js"))();
    expect(redeemWindow.BELLA_ITALIA_REDEEM_CONFIG).toEqual({ VOUCHER_API_URL: SMS_VOUCHER_API });
  });

  it("sends nothing while the API is not configured", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    load("?token=abc", { VOUCHER_API_URL: "" });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(visible()).toEqual(["setup"]);
  });

  it("shows invalid without a token and does not call the API", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    load("");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(visible()).toEqual(["invalid"]);
  });

  it("checks status on opening without redeeming and shows the opt-out link", async () => {
    const fetchMock = vi.fn().mockResolvedValue(reply(200, { ok: true, state: "open", code: "BELLA-1234" }));
    vi.stubGlobal("fetch", fetchMock);
    load("?token=tok-1");
    await shows("valid");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(SMS_VOUCHER_API, expect.objectContaining({
      method: "POST", body: JSON.stringify({ action: "status", token: "tok-1" }),
    }));
    expect(view("valid").textContent).toContain("BELLA-1234");
    expect(el("#sms-preference").hidden).toBe(false);
    expect(el("#unsubscribe-link").textContent).toBe("Von SMS-Angeboten abmelden");
  });

  it("redeems only after a click and shows fresh success with the server timestamp including seconds", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(reply(200, { ok: true, state: "open", code: "BELLA-1234" }))
      .mockResolvedValueOnce(reply(200, { ok: true, state: "redeemed", fresh: true, code: "BELLA-1234", redeemedAt }));
    vi.stubGlobal("fetch", fetchMock);
    load("?token=tok-1");
    await shows("valid");
    const button = el<HTMLButtonElement>("#redeem-button");
    button.click();
    expect(button.disabled).toBe(true);
    button.click();
    await shows("success");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenLastCalledWith(SMS_VOUCHER_API, expect.objectContaining({
      body: JSON.stringify({ action: "redeem", token: "tok-1" }),
    }));
    expect(view("success").textContent).toContain("01.12.2026");
    expect(view("success").textContent).toContain("19:42:07 Uhr");
    expect(localStorage.length + sessionStorage.length).toBe(0);
  });

  it("shows the red already-redeemed screen for fresh false on opening", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reply(200, { ok: true, state: "redeemed", fresh: false, redeemedAt })));
    load("?token=tok-1");
    await shows("redeemed");
    expect(view("redeemed").textContent).toContain("Bereits eingelöst");
    expect(view("redeemed").textContent).toContain("19:42:07 Uhr");
    expect(el("#sms-preference").hidden).toBe(false);
  });

  it("shows red instead of green when a redeem reply has fresh false", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(reply(200, { ok: true, state: "open", code: "BELLA-1234" }))
      .mockResolvedValueOnce(reply(200, { ok: true, state: "redeemed", fresh: false, redeemedAt })));
    load("?token=tok-1");
    await shows("valid");
    el<HTMLButtonElement>("#redeem-button").click();
    await shows("redeemed");
    expect(visible()).not.toContain("success");
  });

  it.each([
    reply(200, { ok: false, state: "redeemed", fresh: true, redeemedAt }),
    reply(200, { ok: true, state: "redeemed", fresh: true }),
    reply(500, null),
  ])("never shows success for an invalid redemption confirmation", async (answer) => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(reply(200, { ok: true, state: "open", code: "BELLA-1234" }))
      .mockResolvedValue(answer));
    load("?token=tok-1");
    await shows("valid");
    el<HTMLButtonElement>("#redeem-button").click();
    await vi.waitFor(() => expect(el("#redeem-error").hidden).toBe(false));
    expect(visible()).toEqual(["valid"]);
  });

  it("requires confirmation before unsubscribe and keeps the voucher open", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(reply(200, { ok: true, state: "open", code: "BELLA-1234" }))
      .mockResolvedValueOnce(reply(200, { ok: true }));
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    load("?token=tok-1");
    await shows("valid");
    el("#unsubscribe-link").click();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    el("#unsubscribe-link").click();
    await vi.waitFor(() => expect(el("#unsubscribe-status").textContent).toBe("Du wurdest erfolgreich von unseren SMS-Angeboten abgemeldet."));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenLastCalledWith(SMS_VOUCHER_API, expect.objectContaining({
      body: JSON.stringify({ action: "unsubscribe", token: "tok-1" }),
    }));
    expect(visible()).toEqual(["valid"]);
    expect(el<HTMLButtonElement>("#redeem-button").disabled).toBe(false);
  });

  it("offers unsubscribe on redeemed vouchers and handles ok false without changing state", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(reply(200, { ok: true, state: "redeemed", fresh: false, redeemedAt }))
      .mockResolvedValueOnce(reply(200, { ok: false }));
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(window, "confirm").mockReturnValue(true);
    load("?token=tok-1");
    await shows("redeemed");
    el("#unsubscribe-link").click();
    await vi.waitFor(() => expect(el("#unsubscribe-status").textContent).toBe("Die Abmeldung hat nicht geklappt. Bitte versuche es erneut."));
    expect(visible()).toEqual(["redeemed"]);
  });

  it("shows a technical error for ok false status replies", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reply(200, { ok: false, state: "error" })));
    load("?token=tok-1");
    await shows("error");
    expect(el("#sms-preference").hidden).toBe(true);
  });
});
