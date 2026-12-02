(function () {
  "use strict";

  const W = window.Wadeh;

  const form = document.getElementById("owner-form");

  const fields = {
    name: document.getElementById("owner-name"),
    phone: document.getElementById("owner-phone"),
    city: document.getElementById("owner-city"),
    district: document.getElementById("owner-district"),
    property: document.getElementById("owner-property"),
    deal: document.getElementById("owner-deal"),
    description: document.getElementById("owner-description"),
    confirm: document.getElementById("owner-confirm")
  };

  let config;
  let ready = false;

  /*
   * No submission to a server.
   * No localStorage, cookies or analytics.
   * The form is enabled only after configuration is loaded.
   */

  form.noValidate = true;

  function normalizePhone(value) {
    return W.normalizeDigits(value)
      .replace(/[\s()-]/g, "")
      .trim();
  }

  function updateDistrictOptions() {
    const selectedCity = W.getCity(config, fields.city.value);
    const list = document.getElementById("district-options");

    list.replaceChildren();

    selectedCity.districts.forEach(function (district) {
      const option = document.createElement("option");

      option.value = district.name;

      list.append(option);
    });
  }

  function fieldError(key, message) {
    const field = fields[key];
    const error = document.getElementById(field.id + "-error");

    field.setAttribute("aria-invalid", "true");

    if (error) {
      error.textContent = message;
      error.hidden = false;
    }
  }

  function clearFieldError(key) {
    const field = fields[key];
    const error = document.getElementById(field.id + "-error");

    field.removeAttribute("aria-invalid");

    if (error) {
      error.textContent = "";
      error.hidden = true;
    }
  }

  function clearErrors() {
    Object.keys(fields).forEach(clearFieldError);

    W.show("owner-form-error", false);
  }

  function updateDescriptionCount() {
    W.setText(
      "description-count",
      W.formatNumber(fields.description.value.length) +
        " من ٥٠٠ حرف"
    );
  }

  function validate() {
    clearErrors();

    const values = {
      name: fields.name.value.trim(),
      phone: normalizePhone(fields.phone.value),
      city: fields.city.value,
      district: fields.district.value.trim(),
      property: fields.property.value,
      deal: fields.deal.value,
      description: fields.description.value.trim(),
      confirm: fields.confirm.checked
    };

    const errors = [];

    function invalid(key, message) {
      fieldError(key, message);
      errors.push(key);
    }

    if (
      values.name.length < 2 ||
      values.name.length > 80 ||
      !/\p{L}/u.test(values.name)
    ) {
      invalid("name", "اكتب اسمك بشكل صحيح.");
    }

    if (!/^01[0125][0-9]{8}$/.test(values.phone)) {
      invalid(
        "phone",
        "اكتب رقم موبايل مصري صحيح من ١١ رقم، زي 010xxxxxxxx."
      );
    }

    if (!config.cities.some(city => city.id === values.city)) {
      invalid("city", "اختار المدينة.");
    }

    if (
      values.district.length < 2 ||
      values.district.length > 100
    ) {
      invalid("district", "اكتب اسم المنطقة اللي فيها العقار.");
    }

    if (!Object.hasOwn(W.propertyTypes, values.property)) {
      invalid("property", "اختار نوع العقار.");
    }

    if (!Object.hasOwn(W.dealTypes, values.deal)) {
      invalid("deal", "اختار بيع أو إيجار.");
    }

    if (
      values.description.length < 10 ||
      values.description.length > 500
    ) {
      invalid(
        "description",
        "اكتب وصف بسيط من ١٠ لـ ٥٠٠ حرف عن عقارك."
      );
    }

    if (!values.confirm) {
      invalid(
        "confirm",
        "أكد إنك مالك العقار ومش وسيط."
      );
    }

    if (errors.length) {
      W.setText(
        "owner-form-error",
        "راجع البيانات المحددة قبل ما تكمّل."
      );

      W.show("owner-form-error", true);

      fields[errors[0]].focus();

      return null;
    }

    return values;
  }

  function buildMessage(values) {
    const city = W.getCity(config, values.city);

    return [
      "أهلاً بفريق واضح،",
      "عايز أضيف عقاري مجاناً.",
      "",
      "الاسم: " + values.name,
      "رقم الموبايل: " + values.phone,
      "المدينة: " + city.name,
      "المنطقة: " + values.district,
      "نوع العقار: " + W.propertyTypes[values.property],
      "نوع العرض: " + W.dealTypes[values.deal],
      "",
      "تفاصيل العقار:",
      values.description,
      "",
      "أنا مالك العقار ومش وسيط.",
      "عايز أعرف ميعاد مكالمة التحقق والخطوات المطلوبة."
    ].join("\n");
  }

  form.addEventListener("submit", async function (event) {
    event.preventDefault();

    if (!ready) return;

    const values = validate();

    if (!values) return;

    try {
      const url = W.whatsappURL(config, buildMessage(values));

      /*
       * Same-tab navigation avoids popup blockers.
       * This opens a draft message, not an automatic send.
       */

      const text = buildMessage(values);
      let copied = false;

      try {
        await navigator.clipboard.writeText(text);
        copied = true;
      } catch (e) {}

      if (!copied) {
        W.setText(
          "owner-form-error",
          "ماسنجر مبيقبلش رسالة جاهزة. هتلاقي بياناتك في الخانات، انسخها وابعتها في ماسنجر."
        );
        W.show("owner-form-error", true);
      }

      window.location.assign(url);

    } catch (error) {
      W.setText(
        "owner-form-error",
        "مقدرناش نفتح ماسنجر. جرّب تاني."
      );

      W.show("owner-form-error", true);
    }
  });

  Object.entries(fields).forEach(function ([key, field]) {
    const eventName =
      field.tagName === "SELECT" || field.type === "checkbox"
        ? "change"
        : "input";

    field.addEventListener(eventName, function () {
      clearFieldError(key);

      W.show("owner-form-error", false);

      if (key === "description") updateDescriptionCount();

      if (key === "city" && ready) {
        updateDistrictOptions();
        fields.district.value = "";
      }
    });
  });

  async function init() {
    try {
      config = await W.getConfig();

      W.fillSelect(fields.city, config.cities, null);

      const params = new URLSearchParams(location.search);

      W.setSelectValue(
        fields.city,
        params.get("city") || config.defaultCity,
        config.defaultCity
      );

      updateDistrictOptions();
      updateDescriptionCount();

      ready = true;

      W.show("owner-form-loading", false);
      W.show("owner-form-unavailable", false);
      W.show("owner-form", true);

    } catch (error) {
      console.error("Wadeh owner form:", error);

      W.show("owner-form-loading", false);
      W.show("owner-form-unavailable", true);
    }
  }

  init();
})();
