import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

const endpoint = "https://calp.app.n8n.cloud/webhook/bella-italia-registration";

afterEach(() => vi.unstubAllGlobals());

function reply(status: number, body: unknown) {
  return { status, ok: status >= 200 && status < 300, json: async () => body };
}

describe.each(["public", "docs"])("%s voucher webhook", (folder) => {
  function setup() {
    document.body.innerHTML = readFileSync(`${folder}/index.html`, "utf8").split("<body>")[1]?.split("</body>")[0] ?? "";
    const form = document.querySelector<HTMLFormElement>("#voucher-form");
    const name = document.querySelector<HTMLInputElement>("#vorname");
    const email = document.querySelector<HTMLInputElement>("#email");
    const consent = document.querySelector<HTMLInputElement>("#consent");
    const button = document.querySelector<HTMLButtonElement>('button[type="submit"]');
    const emailError = document.querySelector<HTMLElement>("#email-error");
    if (!form || !name || !email || !consent || !button || !emailError) throw new Error("Missing form controls");
    name.value = " Ali ";
    email.value = " ali@example.com ";
    consent.checked = true;
    new Function(readFileSync(`${folder}/script.js`, "utf8"))();
    return { form, name, email, consent, button, emailError };
  }

  it("POSTs only Vorname and Email as JSON, prevents reload and resets on success", async () => {
    let resolve: ((response: unknown) => void) | undefined;
    const fetchMock = vi.fn(() => new Promise((r) => { resolve = r; }));
    vi.stubGlobal("fetch", fetchMock);
    const { form, name, email, consent, button } = setup();
    const event = new Event("submit", { cancelable: true });
    form.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(button.disabled).toBe(true);
    form.dispatchEvent(new Event("submit", { cancelable: true }));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(endpoint, expect.objectContaining({
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ Vorname: "Ali", Email: "ali@example.com" }),
    }));
    if (!resolve) throw new Error("Request was not started");
    resolve(reply(200, { success: true, message: "Dein Gutschein wurde erfolgreich versendet." }));
    await vi.waitFor(() => expect(name.value).toBe(""));
    expect(email.value).toBe("");
    expect(consent.checked).toBe(false);
    expect(document.getElementById("thanks-view")?.hidden).toBe(false);
  });

  it("shows a 409 message below the email field and keeps the form", async () => {
    const fetchMock = vi.fn().mockResolvedValue(reply(409, { success: false, message: "Diese E-Mail-Adresse wurde bereits verwendet." }));
    vi.stubGlobal("fetch", fetchMock);
    const { form, name, email, consent, button, emailError } = setup();
    form.dispatchEvent(new Event("submit", { cancelable: true }));
    await vi.waitFor(() => expect(button.disabled).toBe(false));
    expect(emailError.hidden).toBe(false);
    expect(emailError.textContent).toBe("Diese E-Mail-Adresse wurde bereits verwendet.");
    expect(emailError.previousElementSibling).toBe(email);
    expect(name.value).toBe(" Ali ");
    expect(email.value).toBe("ali@example.com");
    expect(consent.checked).toBe(true);
    expect(document.getElementById("form-view")?.hidden).toBe(false);
    expect(document.getElementById("thanks-view")?.hidden).toBe(true);
    expect(document.getElementById("error")?.hidden).toBe(true);
  });

  it.each([
    ["a broken body", { status: 409, ok: false, json: async () => { throw new Error("invalid json"); } }],
    ["an empty body", { status: 409, ok: false, json: async () => null }],
    ["success true in the body", reply(409, { success: true, message: "Dein Gutschein wurde erfolgreich versendet." })],
  ])("shows the duplicate email message for a 409 with %s", async (_label, body) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(body));
    const { form, name, button, emailError } = setup();
    form.dispatchEvent(new Event("submit", { cancelable: true }));
    await vi.waitFor(() => expect(button.disabled).toBe(false));
    expect(emailError.hidden).toBe(false);
    expect(emailError.textContent).toBe("Diese E-Mail-Adresse wurde bereits verwendet.");
    expect(document.getElementById("error")?.hidden).toBe(true);
    expect(document.getElementById("thanks-view")?.hidden).toBe(true);
    expect(document.getElementById("form-view")?.hidden).toBe(false);
    expect(name.value).toBe(" Ali ");
  });

  it.each([
    ["200 without success", reply(200, { success: false, message: "Diese E-Mail-Adresse wurde bereits verwendet." })],
    ["200 with a broken body", { status: 200, ok: true, json: async () => { throw new Error("invalid json"); } }],
  ])("keeps the form for a %s reply", async (_label, body) => {
    const fetchMock = vi.fn().mockResolvedValue(body);
    vi.stubGlobal("fetch", fetchMock);
    const { form, name, button, emailError } = setup();
    form.dispatchEvent(new Event("submit", { cancelable: true }));
    await vi.waitFor(() => expect(button.disabled).toBe(false));
    expect(document.getElementById("thanks-view")?.hidden).toBe(true);
    expect(name.value).toBe(" Ali ");
    expect(emailError.hidden).toBe(true);
    expect(document.getElementById("error")?.hidden).toBe(false);
  });

  it.each(["http", "network"])("retains inputs and permits retry after %s failure", async (failure) => {
    const fetchMock = failure === "http" ? vi.fn().mockResolvedValue(reply(500, { success: false, message: "Kaputt" })) : vi.fn().mockRejectedValue(new Error("Network failure"));
    vi.stubGlobal("fetch", fetchMock);
    const { form, name, button } = setup();
    form.dispatchEvent(new Event("submit", { cancelable: true }));
    await vi.waitFor(() => expect(button.disabled).toBe(false));
    expect(name.value).toBe(" Ali ");
    expect(document.getElementById("error")?.hidden).toBe(false);
    expect(document.getElementById("thanks-view")?.hidden).toBe(true);
    fetchMock.mockResolvedValue(reply(200, { success: true, message: "Dein Gutschein wurde erfolgreich versendet." }));
    form.dispatchEvent(new Event("submit", { cancelable: true }));
    await vi.waitFor(() => expect(name.value).toBe(""));
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
