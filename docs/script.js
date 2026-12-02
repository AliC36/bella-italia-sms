document.getElementById("voucher-form").addEventListener("submit", async function (e) {
  e.preventDefault();
  var form = e.currentTarget;
  var button = form.querySelector('button[type="submit"]');
  if (button.disabled) return;
  var name = document.getElementById("vorname").value.trim();
  var rawPhone = document.getElementById("phone").value.trim();
  var marketingConsent = document.getElementById("marketing-consent").checked;
  var error = document.getElementById("error");
  var phoneError = document.getElementById("phone-error");

  function normalizePhone(input) {
    var value = input.trim().replace(/[\s().\-/]/g, "");
    if (value.indexOf("00") === 0) value = "+" + value.slice(2);
    value = value.replace(/^\+490/, "+49");
    if (/^0\d+$/.test(value)) value = "+49" + value.slice(1);
    else if (/^49\d+$/.test(value)) value = "+" + value;
    else if (/^\d+$/.test(value)) value = "+49" + value;
    if (value.indexOf("+49") === 0 && !/^\+49\d{8,11}$/.test(value)) return null;
    return /^\+[1-9]\d{7,14}$/.test(value) ? value : null;
  }

  function errorText(data) {
    if (!data) return "";
    return [data.error, data.reason, data.code, data.message].filter(function (value) {
      return typeof value === "string";
    }).join(" ").toLowerCase();
  }

  function backendError(status, data) {
    var text = errorText(data);
    if (status === 409 || /duplicate|already|bereits/.test(text)) return { field: "phone", message: "Diese Telefonnummer wurde bereits verwendet." };
    if (/insufficient|balance|guthaben/.test(text) || status === 402) return { field: "general", message: "Das SMS-Guthaben reicht derzeit nicht aus. Bitte versuche es später erneut." };
    if (/test.?limit|limit_reached|testlimit/.test(text)) return { field: "general", message: "Das Testlimit wurde erreicht. Bitte versuche es später erneut." };
    if (/test|recipient|empfänger|not_allowed/.test(text)) return { field: "general", message: "Im Testmodus ist nur der freigegebene Testempfänger erlaubt." };
    if (status === 400 || status === 422 || /invalid.?phone|phone.?invalid|ungültige.?telefon/.test(text)) return { field: "phone", message: "Bitte gib eine gültige Telefonnummer ein." };
    return { field: "general", message: "Das Senden hat leider nicht geklappt. Bitte versuche es erneut." };
  }

  var phone = normalizePhone(rawPhone);
  error.hidden = true;
  phoneError.hidden = true;
  if (!name) {
    error.textContent = "Bitte gib deinen Vornamen ein.";
    error.hidden = false;
    return;
  }
  if (!phone) {
    phoneError.textContent = "Bitte gib eine gültige Telefonnummer ein.";
    phoneError.hidden = false;
    return;
  }

  button.disabled = true;
  button.textContent = "Wird gesendet...";
  form.setAttribute("aria-busy", "true");
  var controller = new AbortController();
  var timeout = setTimeout(function () { controller.abort(); }, 30000);

  try {
    var response = await fetch("https://calp.app.n8n.cloud/webhook/bella-italia-sms-voucher", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "register", firstName: name, phone: phone, marketingConsent: marketingConsent }),
      signal: controller.signal
    });
    var data = null;
    try { data = await response.json(); } catch (parseError) { data = null; }
    if (response.ok && data && data.ok !== false && (data.ok === true || data.success === true)) {
      form.reset();
      document.getElementById("thanks-title").textContent = "Grazie, " + name + "!";
      document.getElementById("form-view").hidden = true;
      document.getElementById("thanks-view").hidden = false;
    } else {
      var failure = backendError(response.status, data);
      var target = failure.field === "phone" ? phoneError : error;
      target.textContent = failure.message;
      target.hidden = false;
    }
  } catch (err) {
    error.textContent = "Das Senden hat leider nicht geklappt. Bitte versuche es erneut.";
    error.hidden = false;
  } finally {
    clearTimeout(timeout);
    button.disabled = false;
    button.textContent = "Gutschein jetzt sichern";
    form.removeAttribute("aria-busy");
  }
});
