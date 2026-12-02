import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Index } from "@/routes/index";
import { SMS_VOUCHER_API } from "@/lib/sms";

afterEach(() => vi.unstubAllGlobals());

function reply(status: number, body: unknown) {
  return { status, ok: status >= 200 && status < 300, json: async () => body };
}

const submitButton = () => screen.getByRole("button", { name: "Gutschein jetzt sichern" });

function fillAndSubmit(phone = "0151 23456789") {
  fireEvent.change(screen.getByLabelText("Vorname"), { target: { value: "Ali" } });
  fireEvent.change(screen.getByLabelText("Handynummer"), { target: { value: phone } });
  fireEvent.click(submitButton());
}

describe("SMS voucher form", () => {
  it("defaults to +49, leaves marketing consent optional and sends normalized registration data", async () => {
    const fetchMock = vi.fn().mockResolvedValue(reply(200, { ok: true }));
    vi.stubGlobal("fetch", fetchMock);
    render(<Index />);
    expect(screen.getByLabelText("Handynummer")).toHaveValue("");
    expect(screen.getByRole("button", { name: "Land auswählen: Deutschland +49" })).toBeInTheDocument();
    expect(screen.getByRole("checkbox")).not.toBeChecked();
    expect(screen.getByRole("checkbox")).not.toBeRequired();
    fillAndSubmit();
    expect(await screen.findByText("Grazie, Ali!")).toBeInTheDocument();
    expect(screen.getByText("Dein Gutschein wurde per SMS verschickt. Schau auf dein Smartphone!")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(SMS_VOUCHER_API, expect.objectContaining({
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "register", firstName: "Ali", phone: "+4915123456789", marketingConsent: false }),
    }));
  });

  it("detects a pasted international number and submits its own E.164 country code", async () => {
    const fetchMock = vi.fn().mockResolvedValue(reply(200, { ok: true }));
    vi.stubGlobal("fetch", fetchMock);
    render(<Index />);
    fireEvent.change(screen.getByLabelText("Vorname"), { target: { value: "Ali" } });
    fireEvent.paste(screen.getByLabelText("Handynummer"), { clipboardData: { getData: () => "+1 202-555-0123" } });
    expect(screen.getByRole("button", { name: "Land auswählen: Vereinigte Staaten +1" })).toBeInTheDocument();
    expect(screen.getByLabelText("Handynummer")).toHaveValue("+1 202 555 0123");
    fireEvent.click(submitButton());
    await screen.findByText("Grazie, Ali!");
    expect(fetchMock).toHaveBeenCalledWith(SMS_VOUCHER_API, expect.objectContaining({
      body: JSON.stringify({ action: "register", firstName: "Ali", phone: "+12025550123", marketingConsent: false }),
    }));
  });

  it("searches countries and validates a national number using the selected foreign country", async () => {
    const fetchMock = vi.fn().mockResolvedValue(reply(200, { ok: true }));
    vi.stubGlobal("fetch", fetchMock);
    render(<Index />);
    fireEvent.click(screen.getByRole("button", { name: "Land auswählen: Deutschland +49" }));
    fireEvent.change(screen.getByLabelText("Land oder Vorwahl suchen"), { target: { value: "Vereinigte Staaten" } });
    fireEvent.click(screen.getByRole("option", { name: /Vereinigte Staaten/ }));
    expect(screen.getByText(/Beispiel Vereinigte Staaten: \+1/)).toBeInTheDocument();
    fillAndSubmit("2025550123");
    await screen.findByText("Grazie, Ali!");
    expect(fetchMock).toHaveBeenCalledWith(SMS_VOUCHER_API, expect.objectContaining({
      body: JSON.stringify({ action: "register", firstName: "Ali", phone: "+12025550123", marketingConsent: false }),
    }));
  });

  it("includes true only after explicit marketing consent", async () => {
    const fetchMock = vi.fn().mockResolvedValue(reply(200, { ok: true }));
    vi.stubGlobal("fetch", fetchMock);
    render(<Index />);
    fireEvent.click(screen.getByRole("checkbox"));
    fillAndSubmit();
    await screen.findByText("Grazie, Ali!");
    expect(fetchMock).toHaveBeenCalledWith(SMS_VOUCHER_API, expect.objectContaining({
      body: JSON.stringify({ action: "register", firstName: "Ali", phone: "+4915123456789", marketingConsent: true }),
    }));
  });

  it("rejects an invalid phone number without contacting the API", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    render(<Index />);
    fillAndSubmit("abc");
    expect(screen.getByText("Bitte gib eine gültige Telefonnummer ein.")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shows a duplicate phone error and retains consent", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reply(409, { ok: false, error: "duplicate" })));
    render(<Index />);
    fireEvent.click(screen.getByRole("checkbox"));
    fillAndSubmit();
    expect(await screen.findByText("Diese Telefonnummer wurde bereits verwendet.")).toBeInTheDocument();
    expect(screen.getByLabelText("Vorname")).toHaveValue("Ali");
    expect(screen.getByLabelText("Handynummer")).toHaveValue("0151 23456789");
    expect(screen.getByRole("checkbox")).toBeChecked();
    expect(submitButton()).toBeEnabled();
  });

  it("disables the button while processing and never retries automatically", async () => {
    let resolve: ((value: unknown) => void) | undefined;
    const fetchMock = vi.fn(() => new Promise((r) => { resolve = r; }));
    vi.stubGlobal("fetch", fetchMock);
    render(<Index />);
    fillAndSubmit();
    expect(screen.getByRole("button", { name: "Wird gesendet..." })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Wird gesendet..." }));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    resolve?.(reply(200, { ok: false, error: "test_limit_reached" }));
    expect(await screen.findByText("Das Testlimit wurde erreicht. Bitte versuche es später erneut.")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
