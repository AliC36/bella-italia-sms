(function () {
  var config = window.BELLA_ITALIA_ADMIN_CONFIG || {};
  var session = window.BellaItaliaSession;
  var form = document.getElementById("login-form");
  var password = document.getElementById("password");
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
    var value = password.value;
    error.hidden = true;
    notice.hidden = true;
    if (!value) { fail("Bitte gib dein Passwort ein."); return; }
    if (!session.isConfigured(config.ADMIN_API_URL)) {
      fail("Die Anmeldung ist noch nicht eingerichtet.");
      return;
    }

    button.disabled = true;
    button.textContent = "Wird geprüft...";
    form.setAttribute("aria-busy", "true");
    var controller = new AbortController();
    var timeout = setTimeout(function () { controller.abort(); }, 30000);

    try {
      var response = await fetch(config.ADMIN_API_URL.trim(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "login", password: value }),
        signal: controller.signal
      });
      var data = null;
      try { data = await response.json(); } catch (parseError) { data = null; }
      if (response.ok && data && data.ok !== false && (data.ok === true || data.success === true) && typeof data.session === "string" && data.session) {
        session.start(data);
        password.value = "";
        session.go("dashboard.html");
      } else if (response.status === 429) {
        fail("Zu viele Anmeldeversuche. Bitte versuche es später erneut.");
      } else if (response.status === 401 || response.status === 403 || (data && data.ok === false && response.status < 500)) {
        fail("Ungültiges Passwort. Bitte versuche es erneut.");
      } else {
        fail("Die Anmeldung hat leider nicht geklappt. Bitte versuche es erneut.");
      }
    } catch (err) {
      fail("Die Anmeldung hat leider nicht geklappt. Bitte versuche es erneut.");
    } finally {
      clearTimeout(timeout);
      password.value = "";
      button.disabled = false;
      button.textContent = "Anmelden";
      form.removeAttribute("aria-busy");
    }
  });
})();
