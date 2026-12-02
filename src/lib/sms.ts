export type ApiReply = Record<string, unknown> | null;

export const SMS_VOUCHER_API = "https://calp.app.n8n.cloud/webhook/bella-italia-sms-voucher";
export const SMS_ADMIN_API = "https://calp.app.n8n.cloud/webhook/bella-italia-sms-admin";
export const PUBLIC_WEBSITE_URL = "https://alic36.github.io/bella-italia-sms";
export const PLACEHOLDER_TOKEN = "0123456789abcdef0123456789abcdef01234567";
export const SMS_PRICE_PER_SEGMENT = 0.075;
export const SMS_SEGMENT_LIMIT = 160;

export function normalizePhone(input: string): string | null {
  let value = input.trim().replace(/[\s().\-/]/g, "");
  if (value.startsWith("00")) value = `+${value.slice(2)}`;
  value = value.replace(/^\+490/, "+49");
  if (/^0\d+$/.test(value)) value = `+49${value.slice(1)}`;
  else if (/^49\d+$/.test(value)) value = `+${value}`;
  else if (/^\d+$/.test(value)) value = `+49${value}`;
  if (value.startsWith("+49") && !/^\+49\d{8,11}$/.test(value)) return null;
  return /^\+[1-9]\d{7,14}$/.test(value) ? value : null;
}

// GSM 03.38 basic and extension tables. Extension characters consume two septets.
const GSM_BASIC = "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà";
const GSM_EXTENDED = "^{}\\[~]|€\f";

export function gsmSeptets(text: string): number | null {
  let count = 0;
  for (const character of text) {
    if (GSM_BASIC.includes(character)) count += 1;
    else if (GSM_EXTENDED.includes(character)) count += 2;
    else return null;
  }
  return count;
}

export function optOutSuffix(websiteUrl = PUBLIC_WEBSITE_URL): string {
  return `\n\nInfo & Abmeldung: ${websiteUrl.replace(/\/$/, "")}/redeem/?token=${PLACEHOLDER_TOKEN}`;
}

export function campaignPreview(message: string, websiteUrl?: string): string {
  return `${message.trim()}${optOutSuffix(websiteUrl)}`;
}

export function apiSucceeded(data: ApiReply): boolean {
  return Boolean(data && data["ok"] !== false && (data["ok"] === true || data["success"] === true));
}

function errorText(data: ApiReply): string {
  if (!data) return "";
  return [data["error"], data["reason"], data["code"], data["message"]]
    .filter((value) => typeof value === "string")
    .join(" ")
    .toLowerCase();
}

export function registrationError(status: number, data: ApiReply): { field: "phone" | "general"; message: string } {
  const text = errorText(data);
  if (status === 409 || /duplicate|already|bereits/.test(text)) {
    return { field: "phone", message: "Diese Telefonnummer wurde bereits verwendet." };
  }
  if (/insufficient|balance|guthaben/.test(text) || status === 402) {
    return { field: "general", message: "Das SMS-Guthaben reicht derzeit nicht aus. Bitte versuche es später erneut." };
  }
  if (/test.?limit|limit_reached|testlimit/.test(text)) {
    return { field: "general", message: "Das Testlimit wurde erreicht. Bitte versuche es später erneut." };
  }
  if (/test|recipient|empfänger|not_allowed/.test(text)) {
    return { field: "general", message: "Im Testmodus ist nur der freigegebene Testempfänger erlaubt." };
  }
  if (status === 400 || status === 422 || /invalid.?phone|phone.?invalid|ungültige.?telefon/.test(text)) {
    return { field: "phone", message: "Bitte gib eine gültige Telefonnummer ein." };
  }
  return { field: "general", message: "Das Senden hat leider nicht geklappt. Bitte versuche es erneut." };
}
