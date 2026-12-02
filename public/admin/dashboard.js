(function () {
  var config = window.BELLA_ITALIA_ADMIN_CONFIG || {};
  var session = window.BellaItaliaSession;
  var current = session.get();
  if (!current) { session.go("index.html#abgelaufen"); return; }
  document.body.hidden = false;

  var form = document.getElementById("campaign-form");
  var message = document.getElementById("nachricht");
  var sendButton = document.getElementById("send-button");
  var refreshButton = document.getElementById("balance-refresh");
  var status = document.getElementById("campaign-status");
  var dialog = document.getElementById("confirm-dialog");
  var sending = false;
  var loadingBalance = false;
  var balance = null;
  var PRICE = 0.075;
  var LIMIT = 160;
  var TOKEN = "0123456789abcdef0123456789abcdef01234567";
  var GSM_BASIC = "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà";
  var GSM_EXTENDED = "^{}\\[~]|€\f";
  var website = typeof config.PUBLIC_WEBSITE_URL === "string" ? config.PUBLIC_WEBSITE_URL.replace(/\/$/, "") : window.location.origin;
  var optOut = "Info & Abmeldung: " + website + "/redeem/?token=" + TOKEN;

  function end(reason) {
    session.clear();
    session.go("index.html#" + reason);
  }

  function checkSession() {
    if (!session.get()) { end("abgelaufen"); return false; }
    return true;
  }
  setTimeout(checkSession, Math.min(Math.max(current.expiresAt - Date.now(), 0) + 500, 2147483000));
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) checkSession();
  });

  document.getElementById("logout-button").addEventListener("click", function () { end("abgemeldet"); });

  function euro(value) {
    return new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR", minimumFractionDigits: 3 }).format(value).replace(/\u00a0/g, " ");
  }

  function showStatus(kind, text) {
    status.className = "status " + kind;
    status.textContent = text;
    status.hidden = false;
  }

  function succeeded(data) {
    return Boolean(data && data.ok !== false && (data.ok === true || data.success === true));
  }

  function gsmSeptets(text) {
    var count = 0;
    for (var i = 0; i < text.length; i += 1) {
      var character = text[i];
      if (GSM_BASIC.indexOf(character) !== -1) count += 1;
      else if (GSM_EXTENDED.indexOf(character) !== -1) count += 2;
      else return null;
    }
    return count;
  }

  function fullText() {
    return message.value.trim() + "\n\n" + optOut;
  }

  function septets() {
    return gsmSeptets(fullText());
  }

  function update() {
    var count = septets();
    var hasMessage = Boolean(message.value.trim());
    var segments = hasMessage && count !== null && count > 0 && count <= LIMIT ? 1 : 0;
    var cost = segments * PRICE;
    document.getElementById("nachricht-count").textContent = (count === null ? "Nicht GSM-7" : count) + " / " + LIMIT + " GSM-7-Septeten";
    document.getElementById("segment-count").textContent = String(segments);
    document.getElementById("estimated-cost").textContent = euro(cost);
    document.getElementById("remaining-balance").textContent = balance === null ? "–" : euro(balance - cost);
    var preview = document.getElementById("preview-message");
    preview.textContent = message.value.trim() || "Deine Nachricht erscheint hier.";
    preview.classList.toggle("placeholder", !hasMessage);
    document.getElementById("preview-optout").textContent = optOut;
    sendButton.disabled = sending || loadingBalance || !hasMessage || count === null || count > LIMIT || balance === null || balance < cost;
  }

  async function post(payload, timeoutMs) {
    var controller = new AbortController();
    var timeout = setTimeout(function () { controller.abort(); }, timeoutMs);
    try {
      var response = await fetch(config.ADMIN_API_URL.trim(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: controller.signal
      });
      var data = null;
      try { data = await response.json(); } catch (parseError) { data = null; }
      return { status: response.status, ok: response.ok, data: data };
    } finally {
      clearTimeout(timeout);
    }
  }

  async function loadBalance() {
    if (loadingBalance || sending || !checkSession()) return;
    if (!session.isConfigured(config.ADMIN_API_URL)) {
      showStatus("error", "Das SMS-Dashboard ist noch nicht eingerichtet.");
      return;
    }
    loadingBalance = true;
    refreshButton.disabled = true;
    document.getElementById("balance-value").textContent = "Wird geladen...";
    update();
    try {
      var active = session.get();
      var result = await post({ action: "balance", session: active.session }, 30000);
      if (result.status === 401 || result.status === 403) { end("abgelaufen"); return; }
      var value = result.data ? Number(result.data.balance) : NaN;
      if (result.ok && succeeded(result.data) && isFinite(value) && value >= 0) {
        balance = value;
        document.getElementById("balance-value").textContent = euro(balance);
        var backendSegments = Number(result.data.segments);
        document.getElementById("available-segments").textContent = String(isFinite(backendSegments) && backendSegments >= 0 ? Math.floor(backendSegments) : Math.floor(balance / PRICE));
        status.hidden = true;
      } else {
        balance = null;
        document.getElementById("balance-value").textContent = "Nicht verfügbar";
        document.getElementById("available-segments").textContent = "–";
        showStatus("error", "Das seven.io Guthaben konnte nicht geladen werden.");
      }
    } catch (err) {
      balance = null;
      document.getElementById("balance-value").textContent = "Nicht verfügbar";
      document.getElementById("available-segments").textContent = "–";
      showStatus("error", "Das seven.io Guthaben konnte nicht geladen werden.");
    } finally {
      loadingBalance = false;
      refreshButton.disabled = false;
      update();
    }
  }

  function closeDialog() {
    if (dialog.close) dialog.close(); else dialog.removeAttribute("open");
  }

  message.addEventListener("input", update);
  refreshButton.addEventListener("click", loadBalance);
  update();
  loadBalance();

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (sending || loadingBalance) return;
    status.hidden = true;
    var count = septets();
    if (!message.value.trim()) { showStatus("error", "Bitte gib eine SMS-Nachricht ein."); return; }
    if (count === null) { showStatus("error", "Die Nachricht enthält Zeichen außerhalb von GSM-7."); return; }
    if (count > LIMIT) { showStatus("error", "Die Nachricht inklusive Abmeldelink ist länger als 160 GSM-7-Septeten."); return; }
    if (balance === null || balance < PRICE) { showStatus("error", "Das Guthaben reicht für diese SMS nicht aus."); return; }
    if (!checkSession()) return;
    document.getElementById("confirm-cost").textContent = "Kosten: " + euro(PRICE) + " · Guthaben danach: " + euro(balance - PRICE);
    if (dialog.showModal) dialog.showModal(); else dialog.setAttribute("open", "");
  });

  document.getElementById("confirm-cancel").addEventListener("click", closeDialog);

  document.getElementById("confirm-send").addEventListener("click", async function () {
    closeDialog();
    if (sending || loadingBalance) return;
    var active = session.get();
    if (!active) { end("abgelaufen"); return; }
    var count = septets();
    if (!message.value.trim() || count === null || count > LIMIT || balance === null || balance < PRICE) { update(); return; }

    sending = true;
    sendButton.innerHTML = '<span class="spinner" aria-hidden="true"></span>Wird versendet...';
    form.setAttribute("aria-busy", "true");
    update();
    try {
      var result = await post({ action: "campaign", session: active.session, message: message.value.trim() }, 60000);
      if (result.status === 401 || result.status === 403) { end("abgelaufen"); return; }
      if (result.ok && succeeded(result.data)) {
        var price = Number(result.data.price);
        var parts = Number(result.data.parts);
        var remaining = Number(result.data.remainingBalance);
        if (isFinite(remaining) && remaining >= 0) {
          balance = remaining;
          document.getElementById("balance-value").textContent = euro(balance);
          document.getElementById("available-segments").textContent = String(Math.floor(balance / PRICE));
        }
        var details = [];
        if (isFinite(price)) details.push("Preis: " + euro(price));
        if (isFinite(parts)) details.push("Teile: " + parts);
        if (isFinite(remaining)) details.push("Restguthaben: " + euro(remaining));
        form.reset();
        update();
        showStatus("success", "Die Test-SMS wurde erfolgreich versendet." + (details.length ? " " + details.join(" · ") : ""));
      } else {
        showStatus("error", "Die SMS konnte nicht versendet werden. Bitte prüfe Guthaben, Testempfänger und Testlimit.");
      }
    } catch (err) {
      showStatus("error", "Die SMS konnte nicht versendet werden. Bitte versuche es nicht automatisch erneut.");
    } finally {
      sending = false;
      sendButton.textContent = "Test-SMS versenden";
      form.removeAttribute("aria-busy");
      update();
    }
  });
})();
