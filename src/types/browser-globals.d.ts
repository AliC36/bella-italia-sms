import type { CountryCode } from "libphonenumber-js";
import type { PhoneCountry } from "@/lib/phone";

declare global {
  interface Window {
    BellaItaliaPhone: {
      countries: PhoneCountry[];
      detectCountry: (input: string) => PhoneCountry | null;
      formatInternational: (input: string) => string;
      getCountry: (code: CountryCode) => PhoneCountry;
      normalize: (input: string, country?: CountryCode) => string | null;
      search: (query: string) => PhoneCountry[];
    };
  }
}

export {};
