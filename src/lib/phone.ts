import {
  getCountries,
  getCountryCallingCode,
  getExampleNumber,
  parsePhoneNumberFromString,
  type CountryCode,
  type PhoneNumber,
} from "libphonenumber-js";
import examples from "libphonenumber-js/examples.mobile.json";

export interface PhoneCountry {
  code: CountryCode;
  name: string;
  dialCode: string;
  flag: string;
  example: string;
  nationalExample: string;
}

const regionNames = new Intl.DisplayNames(["de"], { type: "region" });

export function countryFlag(country: CountryCode): string {
  return country.replace(/[A-Z]/g, (letter) => String.fromCodePoint(127397 + letter.charCodeAt(0)));
}

export const PHONE_COUNTRIES: PhoneCountry[] = getCountries()
  .map((code) => {
    const dialCode = `+${getCountryCallingCode(code)}`;
    const example = getExampleNumber(code, examples);
    return {
      code,
      name: regionNames.of(code) ?? code,
      dialCode,
      flag: countryFlag(code),
      example: example?.formatInternational() ?? dialCode,
      nationalExample: example?.formatNational() ?? "",
    };
  })
  .sort((a, b) => a.name.localeCompare(b.name, "de"));

export function getPhoneCountry(code: CountryCode): PhoneCountry {
  return PHONE_COUNTRIES.find((country) => country.code === code) ?? PHONE_COUNTRIES.find((country) => country.code === "DE")!;
}

function parse(input: string, country?: CountryCode): PhoneNumber | undefined {
  const value = input.trim();
  if (!value) return undefined;
  const international = value.startsWith("00") ? `+${value.slice(2)}` : value;
  try {
    return country ? parsePhoneNumberFromString(international, country) : parsePhoneNumberFromString(international);
  } catch {
    return undefined;
  }
}

export function normalizePhone(input: string, country: CountryCode = "DE"): string | null {
  const parsed = parse(input, country);
  return parsed?.isValid() ? parsed.number : null;
}

export function detectPhoneCountry(input: string): PhoneCountry | null {
  if (!/^\+|^00/.test(input.trim())) return null;
  const parsed = parse(input);
  return parsed?.isValid() && parsed.country ? getPhoneCountry(parsed.country) : null;
}

export function formatInternationalPhone(input: string): string {
  const parsed = parse(input);
  return parsed?.isValid() ? parsed.formatInternational() : input;
}

export function searchPhoneCountries(query: string): PhoneCountry[] {
  const needle = query.trim().toLocaleLowerCase("de");
  if (!needle) return PHONE_COUNTRIES;
  const terms = needle.split(/\s+/);
  return PHONE_COUNTRIES.filter((country) => {
    const haystack = `${country.name} ${country.code} ${country.dialCode}`.toLocaleLowerCase("de");
    return terms.every((term) => haystack.includes(term));
  });
}
