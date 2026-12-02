/*
 * Mitarbeiterbereich – Konfiguration
 * ==================================
 * HIER die beiden n8n-Produktions-Webhooks eintragen (jeweils die "Production URL",
 * nicht die Test-URL). Solange ein Feld leer ist, sendet die Seite nichts und zeigt
 * den Hinweis "noch nicht eingerichtet".
 *
 * Diese Datei ist öffentlich lesbar. Niemals PIN, Passwörter oder API-Schlüssel
 * eintragen – die PIN wird ausschließlich in n8n geprüft.
 *
 * 1) AUTH_WEBHOOK_URL – Anmeldung
 *    Anfrage:  POST, Content-Type: application/json, Body: { "pin": "<Eingabe>" }
 *    Antwort bei richtiger PIN:  HTTP 200
 *        { "success": true, "token": "<Sitzungs-Token>", "expiresIn": 1800 }
 *        (expiresIn = Sekunden; alternativ "expiresAt" als ISO-Datum)
 *    Antwort bei falscher PIN:   HTTP 401  { "success": false }
 *    Zu viele Versuche:          HTTP 429
 *
 * 2) CAMPAIGN_WEBHOOK_URL – Kampagne versenden
 *    Anfrage:  POST, Content-Type: application/json,
 *              Body: { "token": "<Sitzungs-Token>", "Betreff": "...", "Nachricht": "..." }
 *    n8n MUSS den Token prüfen, bevor etwas versendet wird.
 *    Antwort nach dem Versand:        HTTP 200  { "success": true }
 *    Token ungültig oder abgelaufen:  HTTP 401  { "success": false }
 *
 * Beide Webhooks müssen Browser-Anfragen von der Website erlauben (CORS,
 * inklusive der OPTIONS-Anfrage), genau wie der bestehende Gutschein-Webhook.
 *
 * SESSION_MAX_MINUTES – späteste automatische Abmeldung im Browser, auch wenn
 * n8n eine längere Laufzeit zurückgibt.
 */
window.BELLA_ITALIA_ADMIN_CONFIG = {
  AUTH_WEBHOOK_URL: "https://calp.app.n8n.cloud/webhook/bella-italia-admin-login",
  CAMPAIGN_WEBHOOK_URL: "https://calp.app.n8n.cloud/webhook/bella-italia-admin-campaign",
  SESSION_MAX_MINUTES: 30
};
