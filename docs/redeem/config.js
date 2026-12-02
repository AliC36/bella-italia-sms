/*
 * Gutschein-Einlösung – Konfiguration
 * ===================================
 * Die beiden n8n-Produktions-Webhooks. Ist ein Feld leer, sendet die Seite nichts
 * und zeigt den Hinweis "noch nicht eingerichtet".
 *
 * Diese Datei ist öffentlich lesbar. Niemals Passwörter oder API-Schlüssel eintragen.
 *
 * Link in der Gutschein-E-Mail:  .../redeem/?token=<eindeutiger Gutschein-Token>
 * Der Token muss lang und nicht erratbar sein (z. B. eine UUID), nicht der Gutschein-Code.
 *
 * Beide Webhooks: POST, Content-Type: application/json, Body: { "token": "<Token>" }
 * Die Antworten dürfen KEINE E-Mail-Adresse und keine anderen Kundendaten enthalten.
 *
 * Antwortfelder aus n8n: success, status, code, redeemedAt, date, time, message.
 * Die Antwort wird immer als JSON gelesen, auch bei HTTP 404 und 409.
 *
 * Status-Werte:
 *    "available"         Gutschein verfügbar (mit "code")
 *    "redeemed"          gerade eingelöst – nur vom Einlöse-Webhook, mit "success": true
 *    "already_redeemed"  war schon eingelöst (mit ursprünglichem Zeitpunkt)
 *    "invalid"           unbekannter Token
 *    "error"             technischer Fehler
 *
 * 1) STATUS_WEBHOOK_URL – Status abfragen (löst NIE ein)
 * 2) REDEEM_WEBHOOK_URL – Einlösen (nur nach Klick auf "Jetzt einlösen")
 *
 * Zeitpunkt: "date" + "time" (z. B. "01.12.2026" / "19:42:07") werden unverändert angezeigt;
 * fehlen sie, wird "redeemedAt" (ISO-Datum mit Zeitzone) in deutscher Zeit dargestellt.
 * Die Seite erfindet nie selbst ein Datum.
 * n8n MUSS selbst sicherstellen, dass ein Gutschein nur einmal eingelöst werden kann.
 *
 * Beide Webhooks müssen Browser-Anfragen von der Website erlauben (CORS,
 * inklusive der OPTIONS-Anfrage), genau wie der bestehende Gutschein-Webhook.
 */
window.BELLA_ITALIA_REDEEM_CONFIG = {
  STATUS_WEBHOOK_URL: "https://calp.app.n8n.cloud/webhook/bella-italia-voucher-status",
  REDEEM_WEBHOOK_URL: "https://calp.app.n8n.cloud/webhook/bella-italia-voucher-redeem"
};
