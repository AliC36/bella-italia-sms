/*
 * SMS-Gutschein – öffentliche Konfiguration
 * Alle Aktionen laufen über denselben Voucher-API-Endpunkt.
 * Niemals Passwörter, API-Schlüssel oder Kundendaten in dieser Datei speichern.
 *
 * POST { action: "status", token }       – Status abfragen, löst nie ein
 * POST { action: "redeem", token }       – nur nach ausdrücklichem Klick
 * POST { action: "unsubscribe", token }  – nur nach Bestätigung
 *
 * Antworten: ok, state ("open" oder "redeemed"), fresh, code, redeemedAt.
 * redeemedAt stammt ausschließlich vom Backend und wird mit Sekunden dargestellt.
 */
window.BELLA_ITALIA_REDEEM_CONFIG = {
  VOUCHER_API_URL: "https://calp.app.n8n.cloud/webhook/bella-italia-sms-voucher"
};
