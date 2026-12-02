// Sitzung des Mitarbeiterbereichs: nur der von n8n ausgestellte Token und sein
// Ablaufzeitpunkt, im sessionStorage (endet mit dem Schließen des Tabs).
// Die PIN wird nie gespeichert.
window.BellaItaliaSession = (function () {
  var KEY = "bella-italia-admin-session";
  var config = window.BELLA_ITALIA_ADMIN_CONFIG || {};

  function maxMs() {
    var minutes = Number(config.SESSION_MAX_MINUTES);
    return (minutes > 0 ? minutes : 30) * 60000;
  }

  function clear() {
    try { sessionStorage.removeItem(KEY); } catch (e) { /* ignore */ }
  }

  function get() {
    try {
      var stored = JSON.parse(sessionStorage.getItem(KEY) || "null");
      if (stored && typeof stored.token === "string" && stored.token && stored.expiresAt > Date.now()) return stored;
    } catch (e) { /* ignore */ }
    clear();
    return null;
  }

  // data = Antwort des Anmelde-Webhooks. Gibt die gespeicherte Sitzung zurück.
  function start(data) {
    var now = Date.now();
    var limit = now + maxMs();
    var expiresAt = limit;
    var seconds = Number(data.expiresIn);
    var date = data.expiresAt ? new Date(data.expiresAt).getTime() : NaN;
    if (seconds > 0) expiresAt = now + seconds * 1000;
    else if (date > now) expiresAt = date;
    if (expiresAt > limit) expiresAt = limit;
    var stored = { token: data.token, expiresAt: expiresAt };
    sessionStorage.setItem(KEY, JSON.stringify(stored));
    return stored;
  }

  function isConfigured(url) {
    return typeof url === "string" && /^https:\/\/\S+$/.test(url.trim());
  }

  function go(url) { window.location.replace(url); }

  return { get: get, start: start, clear: clear, isConfigured: isConfigured, go: go };
})();
