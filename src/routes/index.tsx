import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Bella Italia – Gratis-Vorspeise sichern" },
      { name: "description", content: "Bella Italia – Italienische Küche. Mediterrane Lebensfreude. Sichere dir jetzt deine Gratis-Vorspeise." },
      { property: "og:title", content: "Bella Italia – Gratis-Vorspeise sichern" },
      { property: "og:description", content: "Sichere dir jetzt deine Gratis-Vorspeise im Bella Italia." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

export function Index() {
  const [done, setDone] = useState(false);
  const [name, setName] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [emailError, setEmailError] = useState("");

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (sending) return;
    const form = e.currentTarget;
    const values = new FormData(form);
    const firstName = name.trim();
    const email = String(values.get("email") ?? "").trim();
    if (!firstName) {
      setError("Bitte gib deinen Vornamen ein.");
      return;
    }
    setError("");
    setEmailError("");
    setSending(true);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);
    try {
      const response = await fetch("https://calp.app.n8n.cloud/webhook/bella-italia-registration", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ Vorname: firstName, Email: email }),
        signal: controller.signal,
      });
      let data: { success?: boolean; message?: string } | null = null;
      try {
        data = (await response.json()) as { success?: boolean; message?: string };
      } catch {
        data = null;
      }
      // 409 = email already used: handled before the generic !response.ok check.
      if (response.status === 409) {
        setEmailError("Diese E-Mail-Adresse wurde bereits verwendet.");
      } else if (!response.ok) {
        throw new Error(`Webhook request failed with status ${response.status}`);
      } else if (response.status === 200 && data && data.success === true) {
        form.reset();
        setName("");
        setDone(true);
      } else {
        throw new Error(`Unexpected webhook response ${response.status}`);
      }
    } catch {
      setError("Das Senden hat leider nicht geklappt. Bitte versuche es erneut.");
    } finally {
      clearTimeout(timeout);
      setSending(false);
    }
  }

  return (
    <main className="relative min-h-screen bg-italia px-4 pb-8 pt-6 font-sans text-foreground sm:pt-10">
      {/* Static staff area (public/admin), not an app route — hence a plain link. */}
      <a href="/admin/index.html" aria-label="Mitarbeiterbereich" title="Mitarbeiterbereich"
        className="absolute right-3.5 top-3.5 grid size-9 place-items-center rounded-full border border-primary/50 text-primary transition-colors hover:bg-primary/10 focus-visible:border-primary focus-visible:outline-hidden">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="8" r="4" />
          <path d="M4 20.5c1.2-3.6 4.3-5.5 8-5.5s6.8 1.9 8 5.5" />
        </svg>
      </a>
      <div className="mx-auto max-w-[26rem]">
        <header className="text-center">
          <h1 className="inline-flex flex-col items-center leading-none">
            <span className="font-display text-[3.5rem] font-semibold italic tracking-tight sm:text-[4.25rem]">Bella</span>{" "}
            <span className="mt-1 flex items-center gap-2.5 pl-[0.55em] text-[0.72rem] font-semibold uppercase tracking-[0.55em] text-primary before:h-px before:w-7 before:bg-primary after:h-px after:w-7 after:bg-primary">
              Italia
            </span>
          </h1>
          <p className="mt-2.5 font-display text-lg italic text-on-background-muted">Italienische Küche. Mediterrane Lebensfreude.</p>
        </header>

        <section className="card-frame mt-10 rounded-[1.25rem] bg-card px-5 pb-6 pt-6 text-card-foreground shadow-elegant sm:px-7">
          <div className="relative mx-auto -mt-[2.6rem] flex w-max max-w-full flex-col items-center rounded-full border border-primary bg-secondary px-6 py-2 text-center shadow-lg">
            <span className="text-[0.62rem] font-semibold uppercase tracking-[0.3em] text-primary">Dein Willkommensgeschenk</span>
            <span className="font-display text-[1.6rem] font-semibold italic leading-tight text-primary-glow">Gratis-Vorspeise</span>
          </div>
          {done ? (
            <div className="relative mt-4 text-center" role="status" aria-live="polite">
              <h2 className="font-display text-3xl font-semibold leading-tight">Grazie{name ? `, ${name}` : ""}!</h2>
              <p className="mt-2 text-muted-foreground">
                Vielen Dank! Dein Gutschein wird jetzt erstellt und an deine E-Mail-Adresse geschickt.
              </p>
            </div>
          ) : (
            <div className="relative">
              <h2 className="mt-4 text-center font-display text-[1.85rem] font-semibold leading-[1.15] sm:text-[2.1rem]">
                Ein Stück Italien geht aufs Haus.
              </h2>
              <p className="mt-1.5 text-center text-sm text-muted-foreground">
                Melde dich an und genieße deine Vorspeise bei deinem Besuch.
              </p>
              <span aria-hidden="true" className="relative mx-auto mt-3.5 block h-px w-12 bg-primary after:absolute after:left-1/2 after:top-1/2 after:size-1.5 after:-translate-x-1/2 after:-translate-y-1/2 after:rotate-45 after:bg-primary" />
              <form onSubmit={onSubmit} aria-busy={sending} className="mt-4 space-y-3.5">
                <div>
                  <label htmlFor="vorname" className="text-xs font-semibold uppercase tracking-wider">Vorname</label>
                  <input id="vorname" required value={name} onChange={(e) => setName(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-input bg-transparent px-3.5 py-3 outline-hidden focus:border-primary focus:ring-3 focus:ring-primary/25" />
                </div>
                <div>
                  <label htmlFor="email" className="text-xs font-semibold uppercase tracking-wider">E-Mail</label>
                  <input id="email" name="email" type="email" required
                    onChange={() => setEmailError("")}
                    className="mt-1.5 w-full rounded-xl border border-input bg-transparent px-3.5 py-3 outline-hidden focus:border-primary focus:ring-3 focus:ring-primary/25" />
                  {emailError && <p role="alert" className="mt-1.5 text-sm text-destructive">{emailError}</p>}
                </div>
                <label className="flex gap-2.5 text-xs leading-relaxed text-muted-foreground">
                  <input type="checkbox" required className="mt-0.5 size-4.5 shrink-0 accent-secondary" />
                  <span>
                    Ich möchte meinen Gutschein per E-Mail erhalten und bin einverstanden, gelegentlich über
                    Aktionen des Restaurants informiert zu werden. Abmeldung jederzeit möglich.
                  </span>
                </label>
                {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
                <Button type="submit" disabled={sending}
                  className="h-auto w-full rounded-xl border border-primary-deep bg-gold py-3.5 text-base font-bold tracking-wide text-primary-foreground shadow-gold transition-transform hover:-translate-y-px">
                  {sending ? "Wird gesendet..." : "Gutschein jetzt sichern"}
                </Button>
              </form>
            </div>
          )}
        </section>

        <p className="mt-4 text-center text-sm text-on-background-muted">
          ✉️ Dein Gutschein-Code wird dir direkt per E-Mail zugestellt.
        </p>
      </div>
    </main>
  );
}
