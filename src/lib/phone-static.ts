import {
  PHONE_COUNTRIES,
  detectPhoneCountry,
  formatInternationalPhone,
  getPhoneCountry,
  normalizePhone,
  searchPhoneCountries,
} from "./phone";

// Built as an IIFE for GitHub Pages; this entry is never imported by the React app.
window.BellaItaliaPhone = {
  countries: PHONE_COUNTRIES,
  detectCountry: detectPhoneCountry,
  formatInternational: formatInternationalPhone,
  getCountry: getPhoneCountry,
  normalize: normalizePhone,
  search: searchPhoneCountries,
};
