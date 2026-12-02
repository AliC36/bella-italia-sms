import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const statusUrl = "https://example.test/webhook/status";
const redeemUrl = "https://example.test/webhook/redeem";
const config = { STATUS_WEBHOOK_URL: statusUrl, REDEEM_WEBHOOK_URL: redeemUrl };
const redeemedAt = "2026-12-01T18:42:07Z"; // 19:42:07 in Europe/Berlin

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
  window.history.replaceState(null, "", "/");
});

describe.each(["public", "docs"])("%s voucher redemption page", (folder) => {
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
  const visible = () =>
    [...document.querySelectorAll<HTMLElement>("[data-view]")].filter((v) => !v.hidden).map((v) => v.dataset["view"]);
  const view = (name: string) => el(`[data-view="${name}"]`);
  const shows = (name: string) => vi.waitFor(() => expect(visible()).toEqual([name]));

  it("uses the two production webhooks", () => {
    new Function(read("config.js"))();
    expect(redeemWindow.BELLA_ITALIA_REDEEM_CONFIG).toEqual({
      STATUS_WEBHOOK_URL: "https://calp.app.n8n.cloud/webhook/bella-italia-voucher-status",
      REDEEM_WEBHOOK_URL: "https://calp.app.n8n.cloud/webhook/bella-italia-voucher-redeem",
    });
  });

  it("sends nothing while the webhooks are not configured", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    load("?token=abc", { STATUS_WEBHOOK_URL: "", REDEEM_WEBHOOK_URL: "" });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(visible()).toEqual(["setup"]);
  });

  it("shows the invalid message without a token in the address", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    load("");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(visible()).toEqual(["invalid"]);
    expect(view("invalid").textContent).toContain("Dieser Gutschein ist ungültig.");
  });

  it("only asks for the status on opening and never redeems automatically", async () => {
    const fetchMock = vi.fn().mockResolvedValue(reply(200, { status: "available", code: "BELLA-1234" }));
    vi.stubGlobal("fetch", fetchMock);
    load("?token=tok-1");
    await shows("valid");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(statusUrl, expect.objectContaining({
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: "tok-1" }),
    }));
    expect(view("valid").textContent).toContain("Deine Gratis-Vorspeise");
    expect(view("valid").textContent).toContain("Gutschein verfügbar");
    expect(view("valid").textContent).toContain("BELLA-1234");
    expect(el<HTMLButtonElement>("#redeem-button").disabled).toBe(false);
  });

  it("redeems only after the click, disables the button meanwhile and shows the backend time", async () => {
    let finish: (value: unknown) => void = () => {};
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(reply(200, { status: "available", code: "BELLA-1234" }))
      .mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
    vi.stubGlobal("fetch", fetchMock);
    load("?token=tok-1");
    await shows("valid");
    const button = el<HTMLButtonElement>("#redeem-button");
    button.click();
    expect(button.disabled).toBe(true);
    button.click();
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(fetchMock).toHaveBeenLastCalledWith(redeemUrl, expect.objectContaining({
      method: "POST", body: JSON.stringify({ token: "tok-1" }),
    }));
    finish(reply(200, { success: true, status: "redeemed", code: "BELLA-1234", redeemedAt }));
    await shows("success");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const text = view("success").textContent ?? "";
    expect(text).toContain("Erfolgreich eingelöst");
    expect(text).toContain("01.12.2026");
    expect(text).toContain("19:42:07 Uhr");
    expect(text).toContain("BELLA-1234");
    expect(button.disabled).toBe(true);
    expect(localStorage.length + sessionStorage.length).toBe(0);
  });

  it.each([
    ["a 200 without success", reply(200, { status: "redeemed" })],
    ["a success without a redemption time", reply(200, { success: true })],
    ["a server error", reply(500, null)],
  ])("never shows a successful redemption for %s", async (_name, answer) => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(reply(200, { status: "available", code: "BELLA-1234" }))
      .mockResolvedValue(answer));
    load("?token=tok-1");
    await shows("valid");
    el<HTMLButtonElement>("#redeem-button").click();
    await vi.waitFor(() => expect(el<HTMLButtonElement>("#redeem-button").textContent).toBe("Jetzt einlösen"));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(visible()).not.toContain("success");
  });

  it("lets the guest try again after a failed redemption request", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(reply(200, { status: "available", code: "BELLA-1234" }))
      .mockRejectedValueOnce(new Error("offline")));
    load("?token=tok-1");
    await shows("valid");
    el<HTMLButtonElement>("#redeem-button").click();
    await vi.waitFor(() => expect(el("#redeem-error").hidden).toBe(false));
    expect(visible()).toEqual(["valid"]);
    expect(el<HTMLButtonElement>("#redeem-button").disabled).toBe(false);
  });

  it("shows the original time and no button for an already redeemed voucher", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reply(200, { status: "redeemed", code: "BELLA-1234", redeemedAt })));
    load("?token=tok-1");
    await shows("redeemed");
    const text = view("redeemed").textContent ?? "";
    expect(text).toContain("Bereits eingelöst");
    expect(text).toContain("01.12.2026");
    expect(text).toContain("19:42:07 Uhr");
    expect(text).toContain("Dieser Gutschein kann nicht erneut eingelöst werden.");
    expect(view("redeemed").querySelector("button")).toBeNull();
    expect(el<HTMLButtonElement>("#redeem-button").disabled).toBe(true);
  });

  it("shows already redeemed when the redemption is rejected with 409", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(reply(200, { status: "available", code: "BELLA-1234" }))
      .mockResolvedValueOnce(reply(409, { success: false, status: "redeemed", redeemedAt })));
    load("?token=tok-1");
    await shows("valid");
    el<HTMLButtonElement>("#redeem-button").click();
    await shows("redeemed");
    expect(view("redeemed").textContent).toContain("19:42:07 Uhr");
  });

  it("shows already redeemed with the backend's own date and time for already_redeemed", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      reply(409, { success: false, status: "already_redeemed", code: "BELLA-1234", date: "30.11.2026", time: "21:05:09" })));
    load("?token=tok-1");
    await shows("redeemed");
    const text = view("redeemed").textContent ?? "";
    expect(text).toContain("Bereits eingelöst");
    expect(text).toContain("30.11.2026");
    expect(text).toContain("21:05:09 Uhr");
    expect(el<HTMLButtonElement>("#redeem-button").hidden).toBe(true);
  });

  it("never shows the success screen on opening, even if the status reply says redeemed", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reply(200, { success: true, status: "redeemed", redeemedAt })));
    load("?token=tok-1");
    await shows("redeemed");
  });

  it("shows already redeemed when the click is answered with already_redeemed", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(reply(200, { status: "available", code: "BELLA-1234" }))
      .mockResolvedValueOnce(reply(409, { success: false, status: "already_redeemed", date: "30.11.2026", time: "21:05:09" })));
    load("?token=tok-1");
    await shows("valid");
    el<HTMLButtonElement>("#redeem-button").click();
    await shows("redeemed");
    expect(view("redeemed").textContent).toContain("21:05:09 Uhr");
    expect(el<HTMLButtonElement>("#redeem-button").hidden).toBe(true);
  });

  it("shows the backend's date and time fields on the success screen", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(reply(200, { status: "available", code: "BELLA-1234" }))
      .mockResolvedValueOnce(reply(200, { success: true, status: "redeemed", code: "BELLA-1234", date: "01.12.2026", time: "19:42:07" })));
    load("?token=tok-1");
    await shows("valid");
    el<HTMLButtonElement>("#redeem-button").click();
    await shows("success");
    expect(view("success").textContent).toContain("01.12.2026");
    expect(view("success").textContent).toContain("19:42:07 Uhr");
    expect(el<HTMLButtonElement>("#redeem-button").hidden).toBe(true);
  });

  it.each([
    ["status error", reply(200, { success: false, status: "error", message: "x" })],
    ["a server error", reply(500, null)],
  ])("shows the technical error with a re-check button for %s", async (_name, answer) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(answer));
    load("?token=tok-1");
    await shows("error");
    expect(view("error").querySelector("#retry-button")).not.toBeNull();
  });

  it.each([
    ["HTTP 404", reply(404, null)],
    ["HTTP 404 with a JSON body", reply(404, { success: false, status: "invalid" })],
    ["status invalid", reply(200, { status: "invalid" })],
  ])("shows the invalid message for %s", async (_name, answer) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(answer));
    load("?token=nope");
    await shows("invalid");
  });

  it("asks the backend again when the status could not be loaded", async () => {
    const fetchMock = vi.fn()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(reply(200, { status: "available", code: "BELLA-1234" }));
    vi.stubGlobal("fetch", fetchMock);
    load("?token=tok-1");
    await shows("error");
    el<HTMLButtonElement>("#retry-button").click();
    await shows("valid");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
