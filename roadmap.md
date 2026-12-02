# SMS conversion

- [x] Replace registration email with validated German phone normalization and optional SMS consent.
- [x] Move voucher status, redemption and SMS opt-out to the single Voucher API.
- [x] Replace staff PIN with password sessions from the Admin API.
- [x] Replace email dashboard with GSM-7 SMS editor, phone preview, balance and cost handling; use https://alic36.github.io/bella-italia-sms/ in the opt-out link.
- [x] Mirror docs/ and public/, remove obsolete email files and URLs, and update project guidance.
- [x] Update and run automated tests without sending real SMS; verify the preview and review consistency.
- [x] Commit the completed conversion.

# International phone input

- [x] Add shared libphonenumber-js country data, parsing, validation, E.164 normalization and examples.
- [x] Add a searchable flag/country/dial-code selector to React and static GitHub Pages forms.
- [x] Detect pasted international numbers without forcing +49 and preserve existing registration behavior.
- [x] Update tests and browser checks without sending real SMS; mirror docs/ and public/.
- [x] Review build and commit the international phone update.
