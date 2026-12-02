(function () {
  var config = window.BELLA_ITALIA_ADMIN_CONFIG || {};
  var session = window.BellaItaliaSession;
  var current = session.get();
  if (!current) { session.go("index.html#abgelaufen"); return; }
  document.body.hidden = false;

  var form = document.getElementById("campaign-form");
  var subject = document.getElementById("betreff");
  var message = document.getElementById("nachricht");
  var sendButton = document.getElementById("send-button");
  var status = document.getElementById("campaign-status");
  var dialog = document.getElementById("confirm-dialog");
  var sending = false;

  function end(reason) {
    session.clear();
    session.go("index.html#" + reason);
  }

  // Automatische Abmeldung, sobald die Sitzung abläuft.
  function checkSession() {
    if (!session.get()) { end("abgelaufen"); return false; }
    return true;
  }
  setTimeout(checkSession, Math.min(Math.max(current.expiresAt - Date.now(), 0) + 500, 2147483000));
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) checkSession();
  });

  document.getElementById("logout-button").addEventListener("click", function () { end("abgemeldet"); });

  function showStatus(kind, text) {
    status.className = "status " + kind;
    status.textContent = text;
    status.hidden = false;
  }

  function update() {
    document.getElementById("betreff-count").textContent = subject.value.length + " / " + subject.maxLength;
    document.getElementById("nachricht-count").textContent = message.value.length + " / " + message.maxLength;
    var previewSubject = document.getElementById("preview-subject");
    var previewBody = document.getElementById("preview-body");
    previewSubject.textContent = subject.value.trim() || "Dein Betreff erscheint hier";
    previewBody.textContent = message.value.trim() || "Deine Nachricht erscheint hier.";
    previewSubject.classList.toggle("placeholder", !subject.value.trim());
    previewBody.classList.toggle("placeholder", !message.value.trim());
  }
  subject.addEventListener("input", update);
  message.addEventListener("input", update);
  update();

  function closeDialog() {
    if (dialog.close) dialog.close(); else dialog.removeAttribute("open");
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (sending) return;
    status.hidden = true;
    if (!subject.value.trim()) { showStatus("error", "Bitte gib einen Betreff ein."); return; }
    if (!message.value.trim()) { showStatus("error", "Bitte gib eine Nachricht ein."); return; }
    if (!session.isConfigured(config.CAMPAIGN_WEBHOOK_URL)) {
      showStatus("error", "Der Kampagnen-Versand ist noch nicht eingerichtet. Bitte den Kampagnen-Webhook hinterlegen.");
      return;
    }
    if (!checkSession()) return;
    if (dialog.showModal) dialog.showModal(); else dialog.setAttribute("open", "");
  });

  document.getElementById("confirm-cancel").addEventListener("click", closeDialog);

  document.getElementById("confirm-send").addEventListener("click", async function () {
    closeDialog();
    if (sending) return;
    var active = session.get();
    if (!active) { end("abgelaufen"); return; }

    sending = true;
    sendButton.disabled = true;
    sendButton.innerHTML = '<span class="spinner" aria-hidden="true"></span>Wird versendet...';
    form.setAttribute("aria-busy", "true");
    var controller = new AbortController();
    var timeout = setTimeout(function () { controller.abort(); }, 60000);
    var expired = false;

    try {
      var response = await fetch(config.CAMPAIGN_WEBHOOK_URL.trim(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: active.token, Betreff: subject.value.trim(), Nachricht: message.value.trim() }),
        signal: controller.signal
      });
      var data = null;
      try { data = await response.json(); } catch (parseError) { data = null; }
      // Erfolg nur nach ausdrücklicher Bestätigung von n8n.
      if (response.status === 200 && data && data.success === true) {
        form.reset();
        update();
        showStatus("success", "Die Kampagne wurde erfolgreich versendet.");
      } else if (response.status === 401 || response.status === 403) {
        expired = true;
      } else {
        showStatus("error", "Die Kampagne konnte nicht versendet werden. Bitte versuche es erneut.");
      }
    } catch (err) {
      showStatus("error", "Die Kampagne konnte nicht versendet werden. Bitte versuche es erneut.");
    } finally {
      clearTimeout(timeout);
      sending = false;
      sendButton.disabled = false;
      sendButton.textContent = "Kampagne versenden";
      form.removeAttribute("aria-busy");
    }
    if (expired) end("abgelaufen");
  });
})();
