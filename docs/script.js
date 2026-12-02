(function () {
  var phoneTools = window.BellaItaliaPhone;
  var form = document.getElementById("voucher-form");
  var phone = document.getElementById("phone");
  var phoneError = document.getElementById("phone-error");
  var countryRoot = document.getElementById("country-select");
  var countryTrigger = document.getElementById("country-trigger");
  var countryPicker = document.getElementById("country-picker");
  var countrySearch = document.getElementById("country-search");
  var countryList = document.getElementById("country-list");
  var selectedCountry = "DE";

  function chooseCountry(code) {
    selectedCountry = code;
    var country = phoneTools.getCountry(code);
    document.getElementById("country-flag").textContent = country.flag;
    document.getElementById("country-dial").textContent = country.dialCode;
    countryTrigger.setAttribute("aria-label", "Land auswählen: " + country.name + " " + country.dialCode);
    phone.placeholder = country.nationalExample || country.example;
    document.getElementById("phone-hint").textContent = "Beispiel " + country.name + ": " + country.example;
    renderCountries();
  }

  function renderCountries() {
    var countries = phoneTools.search(countrySearch.value);
    countryList.textContent = "";
    countries.forEach(function (country) {
      var item = document.createElement("li");
      var option = document.createElement("button");
      option.type = "button";
      option.setAttribute("role", "option");
      option.setAttribute("aria-selected", country.code === selectedCountry ? "true" : "false");
      option.dataset.country = country.code;
      option.className = "country-option" + (country.code === selectedCountry ? " selected" : "");
      var flag = document.createElement("span");
      flag.className = "country-option-flag";
      flag.setAttribute("aria-hidden", "true");
      flag.textContent = country.flag;
      var name = document.createElement("span");
      name.className = "country-option-name";
      name.textContent = country.name;
      var dial = document.createElement("span");
      dial.className = "country-option-dial";
      dial.textContent = country.dialCode;
      option.append(flag, name, dial);
      item.append(option);
      countryList.append(item);
    });
    if (!countries.length) {
      var empty = document.createElement("li");
      empty.className = "country-empty";
      empty.textContent = "Kein Land gefunden.";
      countryList.append(empty);
    }
  }

  function showCountries() {
    countrySearch.value = "";
    renderCountries();
    countryPicker.hidden = false;
    countryTrigger.setAttribute("aria-expanded", "true");
    countrySearch.focus();
  }

  function hideCountries() {
    countryPicker.hidden = true;
    countryTrigger.setAttribute("aria-expanded", "false");
  }

  countryTrigger.addEventListener("click", function () {
    if (countryPicker.hidden) showCountries(); else hideCountries();
  });
  countryTrigger.addEventListener("keydown", function (event) {
    if (event.key === "ArrowDown") { event.preventDefault(); showCountries(); }
  });
  countrySearch.addEventListener("input", renderCountries);
  countrySearch.addEventListener("keydown", function (event) {
    if (event.key === "Escape") { hideCountries(); countryTrigger.focus(); }
  });
  countryList.addEventListener("click", function (event) {
    var option = event.target.closest("button[data-country]");
    if (!option) return;
    chooseCountry(option.dataset.country);
    hideCountries();
    countryTrigger.focus();
  });
  document.addEventListener("mousedown", function (event) {
    if (!countryPicker.hidden && !countryRoot.contains(event.target)) hideCountries();
  });

  phone.addEventListener("input", function () {
    phoneError.hidden = true;
    var detected = phoneTools.detectCountry(phone.value);
    if (detected && detected.code !== selectedCountry) chooseCountry(detected.code);
  });
  phone.addEventListener("paste", function (event) {
    var pasted = event.clipboardData ? event.clipboardData.getData("text") : "";
    var detected = phoneTools.detectCountry(pasted);
    if (!detected) return;
    event.preventDefault();
    chooseCountry(detected.code);
    phone.value = phoneTools.formatInternational(pasted);
    phoneError.hidden = true;
  });
  chooseCountry("DE");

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

  form.addEventListener("submit", async function (e) {
    e.preventDefault();
    var button = form.querySelector('button[type="submit"]');
    if (button.disabled) return;
    var name = document.getElementById("vorname").value.trim();
    var marketingConsent = document.getElementById("marketing-consent").checked;
    var error = document.getElementById("error");
    var normalized = phoneTools.normalize(phone.value, selectedCountry);
    error.hidden = true;
    phoneError.hidden = true;
    if (!name) {
      error.textContent = "Bitte gib deinen Vornamen ein.";
      error.hidden = false;
      return;
    }
    if (!normalized) {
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
        body: JSON.stringify({ action: "register", firstName: name, phone: normalized, marketingConsent: marketingConsent }),
        signal: controller.signal
      });
      var data = null;
      try { data = await response.json(); } catch (parseError) { data = null; }
      if (response.ok && data && data.ok !== false && (data.ok === true || data.success === true)) {
        form.reset();
        phone.value = "";
        chooseCountry("DE");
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
})();
