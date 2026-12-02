<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

- Keep the vanilla voucher form in public/ and docs/ synchronized; both POST directly to the configured public webhook so GitHub Pages requires no server.
- Share international phone rules through src/lib/phone.ts; build docs/phone-utils.js with `bun build src/lib/phone-static.ts --outfile docs/phone-utils.js --target=browser --format=iife --minify` and mirror it to public/. Why: React and GitHub Pages need identical libphonenumber-js validation without a runtime CDN dependency.
- The staff area is static vanilla HTML/CSS/JS in docs/admin/, mirrored byte-for-byte in public/admin/; the React landing page only links to it. Why: GitHub Pages serves it with no build.
- The Admin API URL lives only in admin/config.js; never put a password, secret or customer data in frontend files, and never fake a successful login or send. Why: the files are public, authorisation happens in the backend via the returned session.
- Keep the automatic SMS opt-out link in a separate preview element outside the message textarea and editable-message update target; include it in GSM-7 counts but never in the campaign payload. Why: the backend appends it after submission.
- SMS-preview styles live in admin/admin.css; bump the `?v=` query on the admin stylesheet links whenever admin CSS changes. Why: GitHub Pages and browsers cache CSS, so a new page with an old stylesheet renders the preview unstyled.
- The voucher redemption page is static vanilla HTML/CSS/JS in docs/redeem/, mirrored byte-for-byte in public/redeem/; its Voucher API URL lives only in redeem/config.js. Why: GitHub Pages serves it with no build.
- The redemption page reads the voucher token from `?token=`, sends token-based actions, stores nothing, and renders state, code and redeemedAt solely from the backend reply; green success requires an explicit click, fresh:true and a backend timestamp with seconds. Why: the backend is the only authority on voucher status.
- The brand logo is pure typography (italic Cormorant Garamond "Bella Italia") in HTML, never an image file. Why: one source of truth for the static pages and SMS preview, no binary assets to keep in sync.
