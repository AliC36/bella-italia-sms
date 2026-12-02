(function () {
  var config = window.BELLA_ITALIA_ADMIN_CONFIG || {};
  var session = window.BellaItaliaSession;
  var form = document.getElementById("login-form");
  var pin = document.getElementById("pin");
  var button = form.querySelector('button[type="submit"]');
  var error = document.getElementById("login-error");
  var notice = document.getElementById("login-notice");

  if (session.get()) { session.go("dashboard.html"); return; }

  var reason = window.location.hash.replace("#", "");
  if (reason === "abgelaufen") notice.textContent = "Deine Sitzung ist abgelaufen. Bitte melde dich erneut an.";
  if (reason === "abgemeldet") notice.textContent = "Du wurdest abgemeldet.";
  notice.hidden = !notice.textContent;

  function fail(message) {
    error.textContent = message;
    error.hidden = false;
  }

  form.addEventListener("submit", async function (e) {
    e.preventDefault();
    if (button.disabled) return;
    var value = pin.value.trim();
    error.hidden = true;
    notice.hidden = true;
    if (!value) { fail("Bitte gib die Sicherheits-PIN ein."); return; }
    if (!session.isConfigured(config.AUTH_WEBHOOK_URL)) {
      fail("Die Anmeldung ist noch nicht eingerichtet. Bitte den Anmelde-Webhook hinterlegen.");
      return;
    }

    button.disabled = true;
    button.textContent = "Wird geprüft...";
    form.setAttribute("aria-busy", "true");
    var controller = new AbortController();
    var timeout = setTimeout(function () { controller.abort(); }, 30000);

    try {
      var response = await fetch(config.AUTH_WEBHOOK_URL.trim(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin: value }),
        signal: controller.signal
      });
      var data = null;
      try { data = await response.json(); } catch (parseError) { data = null; }
      // Zugang nur, wenn n8n die PIN bestätigt UND einen Sitzungs-Token ausstellt.
      if (response.status === 200 && data && data.success === true && typeof data.token === "string" && data.token) {
        session.start(data);
        pin.value = "";
        session.go("dashboard.html");
      } else if (response.status === 401 || response.status === 403 || (response.status === 200 && data && data.success === false)) {
        fail("Ungültiger PIN. Bitte versuche es erneut.");
      } else if (response.status === 429) {
        fail("Zu viele Anmeldeversuche. Bitte versuche es später erneut.");
      } else {
        fail("Die Anmeldung hat leider nicht geklappt. Bitte versuche es erneut.");
      }
    } catch (err) {
      fail("Die Anmeldung hat leider nicht geklappt. Bitte versuche es erneut.");
    } finally {
      clearTimeout(timeout);
      pin.value = "";
      button.disabled = false;
      button.textContent = "Anmelden";
      form.removeAttribute("aria-busy");
    }
  });
})();
