import { useEffect, useRef, useState, type ClipboardEvent } from "react";
import type { CountryCode } from "libphonenumber-js";
import { detectPhoneCountry, formatInternationalPhone, getPhoneCountry, searchPhoneCountries } from "@/lib/phone";

interface PhoneInputProps {
  value: string;
  country: CountryCode;
  error?: string;
  onChange: (value: string) => void;
  onCountryChange: (country: CountryCode) => void;
}

export function PhoneInput({ value, country, error, onChange, onCountryChange }: PhoneInputProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const selected = getPhoneCountry(country);
  const countries = searchPhoneCountries(search);

  useEffect(() => {
    function closeOutside(event: MouseEvent) {
      if (open && root.current && !root.current.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", closeOutside);
    return () => document.removeEventListener("mousedown", closeOutside);
  }, [open]);

  function showCountries() {
    setSearch("");
    setOpen(true);
    window.setTimeout(() => searchInput.current?.focus(), 0);
  }

  function choose(code: CountryCode) {
    onCountryChange(code);
    setOpen(false);
    trigger.current?.focus();
  }

  function changePhone(next: string) {
    onChange(next);
    const detected = detectPhoneCountry(next);
    if (detected && detected.code !== country) onCountryChange(detected.code);
  }

  function pastePhone(event: ClipboardEvent<HTMLInputElement>) {
    const pasted = event.clipboardData.getData("text");
    const detected = detectPhoneCountry(pasted);
    if (!detected) return;
    event.preventDefault();
    onCountryChange(detected.code);
    onChange(formatInternationalPhone(pasted));
  }

  return (
    <div>
      <label htmlFor="phone" className="text-xs font-semibold uppercase tracking-wider">Handynummer</label>
      <div ref={root} className="relative mt-1.5 grid grid-cols-[auto_minmax(0,1fr)] gap-2">
        <button ref={trigger} type="button" aria-haspopup="listbox" aria-expanded={open} aria-controls="country-list"
          aria-label={`Land auswählen: ${selected.name} ${selected.dialCode}`}
          onClick={() => open ? setOpen(false) : showCountries()}
          onKeyDown={(event) => { if (event.key === "ArrowDown") { event.preventDefault(); showCountries(); } }}
          className="flex min-w-24 items-center justify-center gap-1.5 rounded-xl border border-input bg-card px-2.5 py-3 text-sm text-card-foreground outline-hidden focus:border-primary focus:ring-3 focus:ring-primary/25">
          <span aria-hidden="true" className="text-lg leading-none">{selected.flag}</span>
          <span>{selected.dialCode}</span>
          <svg viewBox="0 0 20 20" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="m6 8 4 4 4-4" /></svg>
        </button>
        <input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" maxLength={40} required value={value}
          placeholder={selected.nationalExample || selected.example} aria-describedby="phone-hint" aria-invalid={Boolean(error)}
          onChange={(event) => changePhone(event.target.value)} onPaste={pastePhone}
          className="min-w-0 w-full rounded-xl border border-input bg-transparent px-3.5 py-3 outline-hidden focus:border-primary focus:ring-3 focus:ring-primary/25" />

        {open && (
          <div className="absolute left-0 top-[calc(100%+0.4rem)] z-30 w-[min(21rem,calc(100vw-4.5rem))] overflow-hidden rounded-xl border border-input bg-card text-card-foreground shadow-elegant">
            <input ref={searchInput} type="search" value={search} onChange={(event) => setSearch(event.target.value)}
              aria-label="Land oder Vorwahl suchen" placeholder="Land oder Vorwahl suchen"
              onKeyDown={(event) => { if (event.key === "Escape") { setOpen(false); trigger.current?.focus(); } }}
              className="w-full border-0 border-b border-input bg-transparent px-3.5 py-3 text-sm outline-hidden focus:ring-0" />
            <ul id="country-list" role="listbox" aria-label="Land auswählen" className="max-h-64 overflow-y-auto p-1.5">
              {countries.map((item) => (
                <li key={item.code}>
                  <button type="button" role="option" aria-selected={item.code === country} onClick={() => choose(item.code)}
                    className={`grid w-full grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm ${item.code === country ? "bg-secondary/10" : ""}`}>
                    <span aria-hidden="true" className="text-lg">{item.flag}</span>
                    <span className="truncate">{item.name}</span>
                    <span className="text-muted-foreground">{item.dialCode}</span>
                  </button>
                </li>
              ))}
              {countries.length === 0 && <li className="px-3 py-4 text-sm text-muted-foreground">Kein Land gefunden.</li>}
            </ul>
          </div>
        )}
      </div>
      <p id="phone-hint" className="mt-1.5 text-xs text-muted-foreground">Beispiel {selected.name}: {selected.example}</p>
      {error && <p role="alert" className="mt-1.5 text-sm text-destructive">{error}</p>}
    </div>
  );
}
