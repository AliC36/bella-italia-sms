(function () {
  var config = window.BELLA_ITALIA_REDEEM_CONFIG || {};
  // Der Token steht nur in der Adresse und wird nirgends gespeichert.
  var token = (new URLSearchParams(window.location.search).get("token") || "").trim();
  var views = document.querySelectorAll("[data-view]");
  var button = document.getElementById("redeem-button");
  var redeemError = document.getElementById("redeem-error");
  var retry = document.getElementById("retry-button");
  var preference = document.getElementById("sms-preference");
  var unsubscribeLink = document.getElementById("unsubscribe-link");
  var unsubscribeStatus = document.getElementById("unsubscribe-status");
  var loading = false;
  var unsubscribing = false;

  function show(name) {
    views.forEach(function (view) { view.hidden = view.getAttribute("data-view") !== name; });
    var valid = name === "valid" || name === "success" || name === "redeemed";
    preference.hidden = !valid;
  }

  function configured(url) {
    return typeof url === "string" && /^https:\/\/\S+$/.test(url.trim());
  }

  function stateOf(data) {
    return data && typeof data.state === "string" ? data.state.trim().toLowerCase() : "";
  }

  function codeOf(data) {
    return data && typeof data.code === "string" ? data.code.trim() : "";
  }

  function succeeded(data) {
    return Boolean(data && data.ok !== false && (data.ok === true || data.success === true));
  }

  // Ausschließlich das Backend-Datum wird formatiert; die Seite erzeugt keinen Einlösezeitpunkt.
  function whenOf(data) {
    var raw = data && typeof data.redeemedAt === "string" ? data.redeemedAt.trim() : "";
    var date = raw ? new Date(raw) : null;
    if (!date || isNaN(date.getTime())) return null;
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

  async function post(action) {
    var controller = new AbortController();
    var timeout = setTimeout(function () { controller.abort(); }, 30000);
    try {
      var response = await fetch(config.VOUCHER_API_URL.trim(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: action, token: token }),
        signal: controller.signal
      });
      var data = null;
      try { data = await response.json(); } catch (parseError) { data = null; }
      return { status: response.status, ok: response.ok, data: data };
    } finally {
      clearTimeout(timeout);
    }
  }

  async function loadStatus() {
    if (loading) return;
    loading = true;
    show("loading");
    try {
      var result = await post("status");
      var state = stateOf(result.data);
      if (state === "redeemed") {
        // Beim Öffnen wurde nichts eingelöst – daher immer die rote Ansicht.
        showRedeemed(whenOf(result.data));
      } else if (state === "invalid" || result.status === 404) {
        lock();
        show("invalid");
      } else if (result.ok && succeeded(result.data) && state === "open" && codeOf(result.data)) {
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
      var result = await post("redeem");
      var state = stateOf(result.data);
      var when = whenOf(result.data);
      if (result.ok && succeeded(result.data) && state === "redeemed" && result.data.fresh === true && when) {
        finished = true;
        lock();
        if (codeOf(result.data)) fill("data-code", codeOf(result.data));
        fill("data-date", when.date);
        fill("data-time", when.time);
        show("success");
      } else if (state === "redeemed" && result.data.fresh === false) {
        finished = true;
        showRedeemed(when);
      } else if (state === "invalid" || result.status === 404) {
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

  unsubscribeLink.addEventListener("click", async function (event) {
    event.preventDefault();
    if (unsubscribing) return;
    if (!window.confirm("Möchtest du dich wirklich von den SMS-Angeboten abmelden? Dein Gutschein bleibt gültig.")) return;
    unsubscribing = true;
    unsubscribeLink.setAttribute("aria-disabled", "true");
    unsubscribeStatus.className = "unsubscribe-status";
    unsubscribeStatus.textContent = "Abmeldung wird gesendet...";
    unsubscribeStatus.hidden = false;
    try {
      var result = await post("unsubscribe");
      if (result.ok && succeeded(result.data)) {
        unsubscribeLink.hidden = true;
        unsubscribeStatus.className = "unsubscribe-status success";
        unsubscribeStatus.textContent = "Du wurdest erfolgreich von unseren SMS-Angeboten abgemeldet.";
      } else {
        throw new Error("Unsubscribe failed");
      }
    } catch (err) {
      unsubscribeStatus.className = "unsubscribe-status error";
      unsubscribeStatus.textContent = "Die Abmeldung hat nicht geklappt. Bitte versuche es erneut.";
    } finally {
      unsubscribing = false;
      unsubscribeLink.removeAttribute("aria-disabled");
    }
  });

  retry.addEventListener("click", loadStatus);

  if (!token) { lock(); show("invalid"); return; }
  if (!configured(config.VOUCHER_API_URL)) { lock(); show("setup"); return; }
  loadStatus();
})();
