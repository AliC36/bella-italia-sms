import { describe, expect, it } from "vitest";
import { campaignPreview, gsmSeptets, normalizePhone, optOutSuffix, PLACEHOLDER_TOKEN, PUBLIC_WEBSITE_URL, registrationError, SMS_PRICE_PER_SEGMENT } from "@/lib/sms";

describe("SMS rules", () => {
  it.each([
    ["0151 23456789", "+4915123456789"],
    ["+49 (0)151 2345-6789", "+4915123456789"],
    ["0049 151 23456789", "+4915123456789"],
    ["151 23456789", "+4915123456789"],
  ])("normalizes %s", (input, expected) => expect(normalizePhone(input)).toBe(expected));

  it.each(["abc", "+49 151 123", "+49 151 12345678901234567890"])("rejects %s", (input) => expect(normalizePhone(input)).toBeNull());

  it("counts basic GSM-7 characters as one septet", () => {
    expect(gsmSeptets("Bella Italia 123")).toBe(16);
  });

  it("counts each extended GSM-7 character as two septets", () => {
    expect(gsmSeptets("^{}\\[~]|€\f")).toBe(20);
  });

  it("rejects characters outside GSM-7", () => {
    expect(gsmSeptets("Ciao 😀")).toBeNull();
  });

  it("includes the public opt-out URL and exactly 40 hexadecimal token characters", () => {
    const suffix = optOutSuffix();
    expect(PUBLIC_WEBSITE_URL).toBe("https://alic36.github.io/bella-italia-sms");
    expect(PLACEHOLDER_TOKEN).toMatch(/^[0-9a-f]{40}$/);
    expect(suffix).toBe(`\n\nInfo & Abmeldung: ${PUBLIC_WEBSITE_URL}/redeem/?token=${PLACEHOLDER_TOKEN}`);
    expect(campaignPreview("Ciao")).toBe(`Ciao${suffix}`);
  });

  it("limits a campaign to one segment costing exactly 0.075 EUR", () => {
    expect(SMS_PRICE_PER_SEGMENT).toBe(0.075);
    expect(gsmSeptets(campaignPreview("Ciao"))).toBeLessThanOrEqual(160);
  });

  it("maps an ok false insufficient-balance response", () => {
    expect(registrationError(200, { ok: false, error: "insufficient_balance" }).message).toBe("Das SMS-Guthaben reicht derzeit nicht aus. Bitte versuche es später erneut.");
  });
});
