document.getElementById("voucher-form").addEventListener("submit", async function (e) {
  e.preventDefault();
  var form = e.currentTarget;
  var button = form.querySelector('button[type="submit"]');
  if (button.disabled) return;
  var name = document.getElementById("vorname").value.trim();
  var email = document.getElementById("email").value.trim();
  var consent = document.getElementById("consent").checked;
  var error = document.getElementById("error");
  var emailError = document.getElementById("email-error");

  var msg = "";
  if (!name) msg = "Bitte gib deinen Vornamen ein.";
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) msg = "Bitte gib eine gültige E-Mail-Adresse ein.";
  else if (!consent) msg = "Bitte bestätige das Häkchen.";

  if (msg) { error.textContent = msg; error.hidden = false; return; }
  error.hidden = true;
  emailError.hidden = true;
  button.disabled = true;
  button.textContent = "Wird gesendet...";
  form.setAttribute("aria-busy", "true");
  var controller = new AbortController();
  var timeout = setTimeout(function () { controller.abort(); }, 30000);

  try {
    var response = await fetch("https://calp.app.n8n.cloud/webhook/bella-italia-registration", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ Vorname: name, Email: email }),
      signal: controller.signal
    });
    var data = null;
    try { data = await response.json(); } catch (parseError) { data = null; }
    // 409 = email already used: handled before the generic !response.ok check.
    if (response.status === 409) {
      emailError.textContent = "Diese E-Mail-Adresse wurde bereits verwendet.";
      emailError.hidden = false;
    } else if (!response.ok) {
      throw new Error("Webhook request failed with status " + response.status);
    } else if (response.status === 200 && data && data.success === true) {
      form.reset();
      document.getElementById("thanks-title").textContent = "Grazie, " + name + "!";
      document.getElementById("form-view").hidden = true;
      document.getElementById("thanks-view").hidden = false;
    } else {
      throw new Error("Unexpected webhook response " + response.status);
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
