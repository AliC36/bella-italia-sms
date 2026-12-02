/*
 * Mitarbeiterbereich – öffentliche SMS-Konfiguration
 * Niemals Passwort, seven.io-Schlüssel oder andere Geheimnisse hier eintragen.
 * Das Passwort wird ausschließlich an die Admin API gesendet und nie gespeichert.
 *
 * POST { action: "login", password }
 * POST { action: "balance", session }
 * POST { action: "campaign", session, message }
 */
window.BELLA_ITALIA_ADMIN_CONFIG = {
  ADMIN_API_URL: "https://calp.app.n8n.cloud/webhook/bella-italia-sms-admin",
  PUBLIC_WEBSITE_URL: "https://alic36.github.io/bella-italia-sms",
  SESSION_MAX_MINUTES: 30
};
