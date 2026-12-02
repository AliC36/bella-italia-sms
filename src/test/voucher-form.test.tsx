import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Index } from "@/routes/index";

const endpoint = "https://calp.app.n8n.cloud/webhook/bella-italia-registration";

afterEach(() => vi.unstubAllGlobals());

function reply(status: number, body: unknown) {
  return { status, ok: status >= 200 && status < 300, json: async () => body };
}

const submitButton = () => screen.getByRole("button", { name: "Gutschein jetzt sichern" });

function fillAndSubmit() {
  fireEvent.change(screen.getByLabelText("Vorname"), { target: { value: "Ali" } });
  fireEvent.change(screen.getByLabelText("E-Mail"), { target: { value: "ali@example.com" } });
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(submitButton());
}

describe("voucher form responses", () => {
  it("shows the 409 message below the email field and keeps the form", async () => {
    const fetchMock = vi.fn().mockResolvedValue(reply(409, { success: false, message: "Diese E-Mail-Adresse wurde bereits verwendet." }));
    vi.stubGlobal("fetch", fetchMock);
    render(<Index />);
    fillAndSubmit();

    expect(await screen.findByText("Diese E-Mail-Adresse wurde bereits verwendet.")).toBeInTheDocument();
    expect(screen.getByLabelText("Vorname")).toHaveValue("Ali");
    expect(screen.getByLabelText("E-Mail")).toHaveValue("ali@example.com");
    expect(screen.getByRole("checkbox")).toBeChecked();
    expect(screen.queryByText(/Grazie/)).toBeNull();
    expect(submitButton()).toBeEnabled();
    expect(fetchMock).toHaveBeenCalledWith(endpoint, expect.objectContaining({
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ Vorname: "Ali", Email: "ali@example.com" }),
    }));
  });

  it("shows the thank-you screen for 200 with success true", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reply(200, { success: true, message: "Dein Gutschein wurde erfolgreich versendet." })));
    render(<Index />);
    fillAndSubmit();

    expect(await screen.findByText("Grazie!")).toBeInTheDocument();
    expect(screen.queryByLabelText("E-Mail")).toBeNull();
  });

  it.each([
    ["a broken body", { status: 409, ok: false, json: async () => { throw new Error("invalid json"); } }],
    ["success true in the body", reply(409, { success: true, message: "Dein Gutschein wurde erfolgreich versendet." })],
  ])("shows the duplicate email message for a 409 with %s", async (_label, body) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(body));
    render(<Index />);
    fillAndSubmit();

    expect(await screen.findByText("Diese E-Mail-Adresse wurde bereits verwendet.")).toBeInTheDocument();
    expect(screen.queryByText(/Das Senden hat leider nicht geklappt/)).toBeNull();
    expect(screen.queryByText(/Grazie/)).toBeNull();
    expect(screen.getByLabelText("E-Mail")).toHaveValue("ali@example.com");
    expect(submitButton()).toBeEnabled();
  });

  it.each([
    ["200 without success", reply(200, { success: false, message: "Diese E-Mail-Adresse wurde bereits verwendet." })],
    ["200 with a broken body", { status: 200, ok: true, json: async () => { throw new Error("invalid json"); } }],
  ])("keeps the form for a %s reply", async (_label, body) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(body));
    render(<Index />);
    fillAndSubmit();

    expect(await screen.findByText("Das Senden hat leider nicht geklappt. Bitte versuche es erneut.")).toBeInTheDocument();
    expect(screen.queryByText(/Grazie/)).toBeNull();
    expect(screen.getByLabelText("E-Mail")).toHaveValue("ali@example.com");
    expect(submitButton()).toBeEnabled();
  });
});
