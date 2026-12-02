import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SMS_VOUCHER_API } from "@/lib/sms";

afterEach(() => vi.unstubAllGlobals());

function reply(status: number, body: unknown) {
  return { status, ok: status >= 200 && status < 300, json: async () => body };
}

describe.each(["public", "docs"])("%s SMS voucher registration", (folder) => {
  function setup() {
    document.body.innerHTML = readFileSync(`${folder}/index.html`, "utf8").split("<body>")[1]?.split("</body>")[0] ?? "";
    const form = document.querySelector<HTMLFormElement>("#voucher-form");
    const name = document.querySelector<HTMLInputElement>("#vorname");
    const phone = document.querySelector<HTMLInputElement>("#phone");
    const consent = document.querySelector<HTMLInputElement>("#marketing-consent");
    const button = document.querySelector<HTMLButtonElement>('button[type="submit"]');
    const phoneError = document.querySelector<HTMLElement>("#phone-error");
    if (!form || !name || !phone || !consent || !button || !phoneError) throw new Error("Missing form controls");
    name.value = " Ali ";
    phone.value = "0151 23456789";
    new Function(readFileSync(`${folder}/phone-utils.js`, "utf8"))();
    new Function(readFileSync(`${folder}/script.js`, "utf8"))();
    return { form, name, phone, consent, button, phoneError };
  }

  it("normalizes the German number, sends optional consent as false and resets after success", async () => {
    let resolve: ((response: unknown) => void) | undefined;
    const fetchMock = vi.fn(() => new Promise((r) => { resolve = r; }));
    vi.stubGlobal("fetch", fetchMock);
    const { form, name, phone, consent, button } = setup();
    expect(consent.checked).toBe(false);
    const event = new Event("submit", { cancelable: true });
    form.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(button.disabled).toBe(true);
    form.dispatchEvent(new Event("submit", { cancelable: true }));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(SMS_VOUCHER_API, expect.objectContaining({
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "register", firstName: "Ali", phone: "+4915123456789", marketingConsent: false }),
    }));
    resolve?.(reply(200, { ok: true }));
    await vi.waitFor(() => expect(name.value).toBe(""));
    expect(phone.value).toBe("");
    expect(document.getElementById("country-dial")?.textContent).toBe("+49");
    expect(consent.checked).toBe(false);
    expect(document.getElementById("thanks-view")?.textContent).toContain("Dein Gutschein wurde per SMS verschickt. Schau auf dein Smartphone!");
  });

  it("detects a pasted US international number instead of prepending +49", async () => {
    const fetchMock = vi.fn().mockResolvedValue(reply(200, { ok: true }));
    vi.stubGlobal("fetch", fetchMock);
    const { form, phone } = setup();
    const paste = new Event("paste", { bubbles: true, cancelable: true });
    Object.defineProperty(paste, "clipboardData", { value: { getData: () => "+1 202-555-0123" } });
    phone.dispatchEvent(paste);
    expect(document.getElementById("country-dial")?.textContent).toBe("+1");
    expect(document.getElementById("country-trigger")?.getAttribute("aria-label")).toContain("Vereinigte Staaten");
    expect(phone.value).toBe("+1 202 555 0123");
    form.dispatchEvent(new Event("submit", { cancelable: true }));
    await vi.waitFor(() => expect(document.getElementById("thanks-view")?.hidden).toBe(false));
    expect(fetchMock).toHaveBeenCalledWith(SMS_VOUCHER_API, expect.objectContaining({
      body: JSON.stringify({ action: "register", firstName: "Ali", phone: "+12025550123", marketingConsent: false }),
    }));
  });

  it("searches all countries and validates a US national number against the selected country", async () => {
    const fetchMock = vi.fn().mockResolvedValue(reply(200, { ok: true }));
    vi.stubGlobal("fetch", fetchMock);
    const { form, phone } = setup();
    document.getElementById("country-trigger")?.click();
    expect(document.querySelectorAll("#country-list button[data-country]").length).toBeGreaterThan(240);
    const search = document.getElementById("country-search") as HTMLInputElement;
    search.value = "Vereinigte Staaten +1";
    search.dispatchEvent(new Event("input"));
    const option = document.querySelector<HTMLButtonElement>('#country-list button[data-country="US"]');
    expect(option?.textContent).toContain("Vereinigte Staaten");
    expect(option?.textContent).toContain("+1");
    option?.click();
    expect(document.getElementById("phone-hint")?.textContent).toContain("Beispiel Vereinigte Staaten: +1");
    phone.value = "2025550123";
    form.dispatchEvent(new Event("submit", { cancelable: true }));
    await vi.waitFor(() => expect(document.getElementById("thanks-view")?.hidden).toBe(false));
    expect(fetchMock).toHaveBeenCalledWith(SMS_VOUCHER_API, expect.objectContaining({
      body: JSON.stringify({ action: "register", firstName: "Ali", phone: "+12025550123", marketingConsent: false }),
    }));
  });

  it("sends true only when optional marketing consent was explicitly checked", async () => {
    const fetchMock = vi.fn().mockResolvedValue(reply(200, { ok: true }));
    vi.stubGlobal("fetch", fetchMock);
    const { form, consent } = setup();
    consent.checked = true;
    form.dispatchEvent(new Event("submit", { cancelable: true }));
    await vi.waitFor(() => expect(document.getElementById("thanks-view")?.hidden).toBe(false));
    expect(fetchMock).toHaveBeenCalledWith(SMS_VOUCHER_API, expect.objectContaining({
      body: JSON.stringify({ action: "register", firstName: "Ali", phone: "+4915123456789", marketingConsent: true }),
    }));
  });

  it("validates invalid phone numbers without calling the API", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { form, phone, phoneError } = setup();
    phone.value = "abc";
    form.dispatchEvent(new Event("submit", { cancelable: true }));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(phoneError.textContent).toBe("Bitte gib eine gültige Telefonnummer ein.");
    expect(phoneError.hidden).toBe(false);
  });

  it.each([
    [409, { ok: false, error: "duplicate" }, "Diese Telefonnummer wurde bereits verwendet."],
    [400, { ok: false, error: "invalid_phone" }, "Bitte gib eine gültige Telefonnummer ein."],
  ])("shows the phone error for %i", async (status, body, message) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reply(status, body)));
    const { form, button, phoneError, name } = setup();
    form.dispatchEvent(new Event("submit", { cancelable: true }));
    await vi.waitFor(() => expect(button.disabled).toBe(false));
    expect(phoneError.textContent).toBe(message);
    expect(phoneError.hidden).toBe(false);
    expect(name.value).toBe(" Ali ");
    expect(document.getElementById("thanks-view")?.hidden).toBe(true);
  });

  it.each([
    [402, { ok: false, error: "insufficient_balance" }, "Das SMS-Guthaben reicht derzeit nicht aus. Bitte versuche es später erneut."],
    [400, { ok: false, error: "test_recipient_only" }, "Im Testmodus ist nur der freigegebene Testempfänger erlaubt."],
    [429, { ok: false, error: "test_limit_reached" }, "Das Testlimit wurde erreicht. Bitte versuche es später erneut."],
    [500, { ok: false, error: "backend_error" }, "Das Senden hat leider nicht geklappt. Bitte versuche es erneut."],
    [200, { ok: false, error: "backend_error" }, "Das Senden hat leider nicht geklappt. Bitte versuche es erneut."],
  ])("handles the backend failure %i without retrying", async (status, body, message) => {
    const fetchMock = vi.fn().mockResolvedValue(reply(status, body));
    vi.stubGlobal("fetch", fetchMock);
    const { form, button } = setup();
    form.dispatchEvent(new Event("submit", { cancelable: true }));
    await vi.waitFor(() => expect(button.disabled).toBe(false));
    expect(document.getElementById("error")?.textContent).toBe(message);
    expect(document.getElementById("thanks-view")?.hidden).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
