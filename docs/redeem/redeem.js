(function () {
  var config = window.BELLA_ITALIA_REDEEM_CONFIG || {};
  // Der Token steht nur in der Adresse (?token=...) und wird nirgends gespeichert.
  var token = (new URLSearchParams(window.location.search).get("token") || "").trim();
  var views = document.querySelectorAll("[data-view]");
  var button = document.getElementById("redeem-button");
  var redeemError = document.getElementById("redeem-error");
  var retry = document.getElementById("retry-button");
  var loading = false;

  function show(name) {
    views.forEach(function (view) { view.hidden = view.getAttribute("data-view") !== name; });
  }

  function configured(url) {
    return typeof url === "string" && /^https:\/\/\S+$/.test(url.trim());
  }

  function stateOf(data) {
    return data && typeof data.status === "string" ? data.status.trim().toLowerCase() : "";
  }

  function codeOf(data) {
    return data && typeof data.code === "string" ? data.code.trim() : "";
  }

  function textOf(data, key) {
    return data && typeof data[key] === "string" ? data[key].trim() : "";
  }

  function withUhr(time) {
    return /^\d{1,2}:\d{2}(:\d{2})?$/.test(time) ? time + " Uhr" : time;
  }

  // Datum und Uhrzeit stammen immer aus n8n; ohne gültigen Wert wird nichts angezeigt.
  // Vorrang haben die fertigen Felder "date" und "time" (mit Sekunden), sonst "redeemedAt".
  function whenOf(data) {
    var day = textOf(data, "date");
    var time = textOf(data, "time");
    if (day && /\d{1,2}:\d{2}:\d{2}/.test(time)) return { date: day, time: withUhr(time) };
    var raw = textOf(data, "redeemedAt");
    var date = raw ? new Date(raw) : null;
    if (date && !isNaN(date.getTime())) {
      var parts = {};
      new Intl.DateTimeFormat("de-DE", {
        timeZone: "Europe/Berlin", hourCycle: "h23",
        day: "2-digit", month: "2-digit", year: "numeric",
        hour: "2-digit", minute: "2-digit", second: "2-digit"
      }).formatToParts(date).forEach(function (part) { parts[part.type] = part.value; });
      return {
        date: parts.day + "." + parts.month + "." + parts.year,
        time: parts.hour + ":" + parts.minute + ":" + parts.second + " Uhr"
      };
    }
    if (day && time) return { date: day, time: withUhr(time) };
    return null;
  }

  function fill(attribute, value) {
    document.querySelectorAll("[" + attribute + "]").forEach(function (node) { node.textContent = value; });
  }

  function lock() {
    button.disabled = true;
    button.hidden = true;
  }

  function showRedeemed(when) {
    lock();
    fill("data-date", when ? when.date : "");
    fill("data-time", when ? when.time : "");
    document.querySelector("[data-when-block]").hidden = !when;
    show("redeemed");
  }

  async function post(url) {
    var controller = new AbortController();
    var timeout = setTimeout(function () { controller.abort(); }, 30000);
    try {
      var response = await fetch(url.trim(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: token }),
        signal: controller.signal
      });
      var data = null;
      try { data = await response.json(); } catch (parseError) { data = null; }
      return { status: response.status, data: data };
    } finally {
      clearTimeout(timeout);
    }
  }

  // Fragt nur den Status ab – hier wird nie eingelöst.
  async function loadStatus() {
    if (loading) return;
    loading = true;
    show("loading");
    try {
      var result = await post(config.STATUS_WEBHOOK_URL);
      var state = stateOf(result.data);
      // Die Antwort wird auch bei HTTP 404 und 409 ausgewertet.
      if (state === "redeemed" || state === "already_redeemed" || (!state && result.status === 409)) {
        // Beim Öffnen wurde nichts eingelöst – also immer "Bereits eingelöst".
        showRedeemed(whenOf(result.data));
      } else if (state === "invalid" || (!state && result.status === 404)) {
        lock();
        show("invalid");
      } else if (result.status === 200 && (state === "available" || state === "valid") && codeOf(result.data)) {
        fill("data-code", codeOf(result.data));
        redeemError.hidden = true;
        button.hidden = false;
        button.disabled = false;
        show("valid");
      } else {
        show("error");
      }
    } catch (err) {
      show("error");
    } finally {
      loading = false;
    }
  }

  button.addEventListener("click", async function () {
    if (button.disabled) return;
    button.disabled = true;
    button.textContent = "Wird eingelöst...";
    redeemError.hidden = true;
    var finished = false;
    try {
      var result = await post(config.REDEEM_WEBHOOK_URL);
      var state = stateOf(result.data);
      var when = whenOf(result.data);
      // Erfolg nur, wenn n8n die Einlösung bestätigt UND den Zeitpunkt mitliefert.
      if (result.status === 200 && result.data && result.data.success === true && state === "redeemed" && when) {
        finished = true;
        lock();
        if (codeOf(result.data)) fill("data-code", codeOf(result.data));
        fill("data-date", when.date);
        fill("data-time", when.time);
        show("success");
      } else if (state === "already_redeemed" || state === "redeemed" || (!state && result.status === 409)) {
        finished = true;
        if (when) showRedeemed(when);
        else { lock(); await loadStatus(); }
      } else if (state === "invalid" || (!state && result.status === 404)) {
        finished = true;
        lock();
        show("invalid");
      } else {
        throw new Error("Unexpected redeem response " + result.status);
      }
    } catch (err) {
      redeemError.textContent = "Das Einlösen hat leider nicht geklappt. Bitte versuche es erneut.";
      redeemError.hidden = false;
    } finally {
      button.textContent = "Jetzt einlösen";
      if (!finished) button.disabled = false;
    }
  });

  retry.addEventListener("click", loadStatus);

  if (!token) { lock(); show("invalid"); return; }
  if (!configured(config.STATUS_WEBHOOK_URL) || !configured(config.REDEEM_WEBHOOK_URL)) { lock(); show("setup"); return; }
  loadStatus();
})();
