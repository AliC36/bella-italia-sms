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
- The staff area is static vanilla HTML/CSS/JS in docs/admin/, mirrored byte-for-byte in public/admin/; the React landing page only links to it. Why: GitHub Pages serves it with no build.
- Admin webhook URLs live only in admin/config.js; never put a PIN, secret or customer data in frontend files, and never fake a successful login or send. Why: the files are public, authorisation happens in n8n via the session token.
- Keep fixed campaign email content in separate static elements outside the message textarea and preview-body update target. Why: preview updates and form submission must operate only on the editable campaign message.
- Email-preview styles live in admin/email-preview.css, scoped under `.mail`; bump the `?v=` query on the admin stylesheet links in dashboard.html whenever admin CSS changes. Why: GitHub Pages and browsers cache CSS, so a new page with an old stylesheet renders the preview unstyled.
- The voucher redemption page is static vanilla HTML/CSS/JS in docs/redeem/, mirrored byte-for-byte in public/redeem/; its webhook URLs live only in redeem/config.js. Why: GitHub Pages serves it with no build.
- The redemption page reads the voucher token from `?token=`, sends only that token, stores nothing, and renders status, code and redemption time solely from the n8n reply; a redeemed state needs an explicit click plus a backend-confirmed timestamp. Why: the backend is the only authority on voucher status.
- The brand logo is pure typography (italic Cormorant Garamond "Bella Italia") in HTML, never an image file. Why: one source of truth for the static pages and the email preview, no binary assets to keep in sync.
