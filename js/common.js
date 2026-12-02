(function () {
  "use strict";

  const propertyTypes = Object.freeze({
    apartment: "شقة",
    house: "بيت",
    shop: "محل",
    land: "أرض",
    office: "مكتب",
    other: "نوع تاني"
  });

  const dealTypes = Object.freeze({
    sale: "بيع",
    rent: "إيجار"
  });

  const verificationSteps = Object.freeze([
    { key: "identity", label: "مراجعة بطاقة الرقم القومي" },
    { key: "ownership", label: "مراجعة مستند الملكية" },
    { key: "electricity", label: "مراجعة إيصال كهرباء حديث" },
    { key: "walkthrough", label: "جولة فيديو مباشرة في العقار" }
  ]);

  const numberFormatter = new Intl.NumberFormat("ar-EG", {
    numberingSystem: "arab",
    maximumFractionDigits: 0
  });

  const decimalFormatter = new Intl.NumberFormat("ar-EG", {
    numberingSystem: "arab",
    maximumFractionDigits: 1
  });

  const dateFormatter = new Intl.DateTimeFormat("ar-EG", {
    numberingSystem: "arab",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Africa/Cairo"
  });

  const requests = new Map();

  function hasOwn(object, key) {
    return Object.prototype.hasOwnProperty.call(object, key);
  }

  async function loadJSON(url) {
    if (!requests.has(url)) {
      const request = fetch(url, {
        credentials: "same-origin",
        headers: {
          Accept: "application/json"
        }
      }).then(function (response) {
        if (!response.ok) {
          throw new Error("HTTP " + response.status);
        }

        return response.json();

      }).catch(function (error) {
        requests.delete(url);
        throw error;
      });

      requests.set(url, request);
    }

    return requests.get(url);
  }

  async function getConfig() {
    const config = await loadJSON("/data/config.json");

    if (
      !config ||
      !Array.isArray(config.cities) ||
      !config.cities.length ||
      !config.cities.some(
        city => city.id === config.defaultCity
      ) ||
      config.messengerUrl !== "https://m.me/61597188449399" ||
      !config.messages ||
      config.cities.some(city => !Array.isArray(city.districts))
    ) {
      throw new Error("Invalid configuration");
    }

    return config;
  }

  function getCity(config, cityId) {
    return config.cities.find(city => city.id === cityId) ||
      config.cities.find(city => city.id === config.defaultCity);
  }

  function getDistrictName(config, cityId, districtId) {
    const city = getCity(config, cityId);

    const district = city.districts.find(
      item => item.id === districtId
    );

    return district ? district.name : districtId;
  }

  function normalizeDigits(value) {
    return String(value)
      .replace(/[٠-٩]/g, digit =>
        String(digit.charCodeAt(0) - 1632)
      )
      .replace(/[۰-۹]/g, digit =>
        String(digit.charCodeAt(0) - 1776)
      );
  }

  function arabicDigits(value) {
    return normalizeDigits(value).replace(
      /[0-9]/g,
      digit => String.fromCharCode(1632 + Number(digit))
    );
  }

  function formatNumber(value) {
    if (
      value === null ||
      value === undefined ||
      value === ""
    ) {
      return "—";
    }

    return Number.isFinite(Number(value))
      ? numberFormatter.format(Number(value))
      : "—";
  }

  function formatDecimal(value) {
    return Number.isFinite(value)
      ? decimalFormatter.format(value)
      : "—";
  }

  function formatDate(value) {
    if (!value) return "غير متاح";

    const date = new Date(value);

    return Number.isNaN(date.getTime())
      ? "غير متاح"
      : dateFormatter.format(date);
  }

  function cairoDay(date) {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Africa/Cairo",
      year: "numeric",
      month: "numeric",
      day: "numeric"
    }).formatToParts(date);

    const values = {};

    parts.forEach(function (part) {
      if (part.type !== "literal") {
        values[part.type] = Number(part.value);
      }
    });

    return Date.UTC(
      values.year,
      values.month - 1,
      values.day
    );
  }

  function relativeDate(value) {
    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return "تاريخ غير متاح";
    }

    const days = Math.max(
      0,
      Math.floor(
        (cairoDay(new Date()) - cairoDay(date)) / 86400000
      )
    );

    if (days === 0) return "النهارده";
    if (days === 1) return "من يوم";
    if (days === 2) return "من يومين";

    if (days <= 10) {
      return "من " + formatNumber(days) + " أيام";
    }

    if (days < 30) {
      return "من " + formatNumber(days) + " يوم";
    }

    return formatDate(value);
  }

  function formatPrice(listing) {
    return formatNumber(listing.price) +
      " جنيه" +
      (listing.deal === "rent" ? " / شهر" : "");
  }

  function roomsLabel(count) {
    if (count === 0) return "من غير غرف منفصلة";
    if (count === 1) return "غرفة واحدة";
    if (count === 2) return "غرفتين";

    if (count >= 3 && count <= 10) {
      return formatNumber(count) + " غرف";
    }

    return formatNumber(count) + " غرفة";
  }

  function bathroomsLabel(count) {
    if (count === 0) return "من غير حمام";
    if (count === 1) return "حمام واحد";
    if (count === 2) return "حمامين";

    if (count >= 3 && count <= 10) {
      return formatNumber(count) + " حمامات";
    }

    return formatNumber(count) + " حمام";
  }

  function el(tag, className, content) {
    const element = document.createElement(tag);

    if (className) {
      element.className = className;
    }

    if (content !== undefined && content !== null) {
      element.textContent = String(content);
    }

    return element;
  }

  function svgEl(tag, attributes) {
    const element = document.createElementNS(
      "http://www.w3.org/2000/svg",
      tag
    );

    Object.entries(attributes || {})
      .forEach(function ([key, value]) {
        element.setAttribute(key, String(value));
      });

    return element;
  }

  function setText(id, content) {
    const element = document.getElementById(id);

    if (element) {
      element.textContent = content;
    }
  }

  function show(id, visible) {
    const element = document.getElementById(id);

    if (element) {
      element.hidden = !visible;
    }
  }

  function fillSelect(select, items, allLabel) {
    const selected = select.value;

    select.replaceChildren();

    if (allLabel !== null && allLabel !== undefined) {
      select.append(new Option(allLabel, ""));
    }

    items.forEach(function (item) {
      select.append(new Option(item.name, item.id));
    });

    if (
      Array.from(select.options).some(
        option => option.value === selected
      )
    ) {
      select.value = selected;
    }
  }

  function setSelectValue(select, value, fallback) {
    const valid = Array.from(select.options)
      .some(option => option.value === value);

    select.value = valid ? value : (fallback || "");
  }

  /*
   * ACTUAL VERIFICATION
   *
   * Preview listings can NEVER pass this predicate.
   * Explicit sample:false is required.
   * Explicit verified:true is required.
   * All four real verification checks must be true.
   * The date must be valid and not in the future.
   */

  function isVerified(listing) {
    if (
      !listing ||
      listing.sample !== false ||
      listing.previewVerified === true ||
      listing.verified !== true ||
      !listing.verification ||
      !listing.verification.date
    ) {
      return false;
    }

    const date = new Date(listing.verification.date);

    return !Number.isNaN(date.getTime()) &&
      date.getTime() <= Date.now() &&
      verificationSteps.every(function (step) {
        return listing.verification[step.key] === true;
      });
  }

  /*
   * DISPLAY-ONLY PREVIEW
   *
   * This is not an alternative verification predicate.
   * It must never be used to approve real publication,
   * generate real price statistics or grant verified status.
   */

  function isVerificationPreview(listing) {
    return Boolean(
      listing &&
      listing.sample === true &&
      listing.verified === false &&
      listing.previewVerified === true
    );
  }

  function isPublicListing(listing, config) {
    return Boolean(
      listing &&
      listing.status === "published" &&
      typeof listing.id === "string" &&
      /^[a-zA-Z0-9_-]+$/.test(listing.id) &&
      typeof listing.title === "string" &&
      config.cities.some(city => city.id === listing.city) &&
      hasOwn(propertyTypes, listing.propertyType) &&
      hasOwn(dealTypes, listing.deal) &&
      Number.isFinite(listing.price) &&
      listing.price > 0 &&
      Number.isFinite(listing.area) &&
      listing.area > 0 &&
      (
        (
          listing.sample === true &&
          listing.verified === false
        ) ||
        isVerified(listing)
      )
    );
  }

  async function getListings(config) {
    const data = await loadJSON("/data/listings.json");

    if (!data || !Array.isArray(data.listings)) {
      throw new Error("Invalid listings data");
    }

    const seen = new Set();

    return data.listings.filter(function (listing) {
      if (!isPublicListing(listing, config)) return false;
      if (seen.has(listing.id)) return false;

      seen.add(listing.id);
      return true;
    });
  }

  function whatsappURL(config, message) {
    /* Messenger links cannot carry prefilled text. */
    const url = String(config.messengerUrl);

    if (!/^https:\/\/m\.me\/[0-9A-Za-z.]+$/.test(url)) {
      throw new Error("Invalid Messenger link");
    }

    return url;
  }

  function bindWhatsApp(element, config, message) {
    if (!element) return;

    element.href = whatsappURL(config, message);
    element.target = "_blank";
    element.rel = "noopener noreferrer";
  }

  function listingMessage(listing, config) {
    const city = getCity(config, listing.city);

    if (listing.sample === true) {
      return [
        "أهلاً بفريق واضح،",
        "عندي سؤال عن نموذج تجريبي على الموقع.",
        "رقم النموذج: " + listing.id,
        "العقار: " + listing.title,
        "المدينة: " + city.name,
        "فاهم إن ده مش إعلان لعقار حقيقي."
      ].join("\n");
    }

    return [
      "أهلاً بفريق واضح،",
      "عايز أتواصل مع مالك العقار ده:",
      "رقم الإعلان: " + listing.id,
      "العقار: " + listing.title,
      "المدينة: " + city.name,
      "السعر المعروض: " + formatPrice(listing),
      "ممكن توصلوني بالمالك؟"
    ].join("\n");
  }

  function listingURL(listing) {
    return "/listing.html?id=" +
      encodeURIComponent(listing.id);
  }

  function badgeFor(listing) {
    if (listing.sample === true) {
      return el(
        "span",
        "badge badge-sample",
        "نموذج تجريبي"
      );
    }

    if (isVerified(listing)) {
      return el(
        "span",
        "badge badge-verified",
        "✓ موثّق"
      );
    }

    return el(
      "span",
      "badge badge-neutral",
      "غير موثّق"
    );
  }

  function previewBadge() {
    return el(
      "span",
      "badge badge-preview",
      "موثّق · شكل توضيحي"
    );
  }

  function listingBadges(listing) {
    const fragment = document.createDocumentFragment();

    fragment.append(badgeFor(listing));

    if (isVerificationPreview(listing)) {
      fragment.append(previewBadge());
    }

    return fragment;
  }

  function icon(name) {
    const svg = svgEl("svg", {
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": 1.7,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true"
    });

    const paths = {
      area: [
        "M4 4h16v16H4z",
        "M4 10h4M10 4v4M16 20v-4M20 14h-4"
      ],
      room: [
        "M3 18v-7M21 18v-7M3 15h18",
        "M5 11V7h14v4M5 11h14a2 2 0 0 1 2 2v2H3v-2a2 2 0 0 1 2-2z"
      ],
      bath: [
        "M3 13h18v2a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5z",
        "M6 13V5a3 3 0 0 1 6 0M10 5h4M6 20v2M18 20v2"
      ]
    };

    (paths[name] || paths.area)
      .forEach(function (d) {
        svg.append(svgEl("path", { d: d }));
      });

    return svg;
  }

  function propertySummary(listing) {
    const fragment = document.createDocumentFragment();

    const items = [
      ["area", formatNumber(listing.area) + " م²"]
    ];

    if (Number.isFinite(listing.rooms)) {
      items.push([
        "room",
        roomsLabel(listing.rooms)
      ]);
    }

    if (Number.isFinite(listing.bathrooms)) {
      items.push([
        "bath",
        bathroomsLabel(listing.bathrooms)
      ]);
    }

    items.forEach(function ([name, label]) {
      const item = el("span");

      item.append(
        icon(name),
        document.createTextNode(label)
      );

      fragment.append(item);
    });

    return fragment;
  }

  /*
   * Lightweight local SVG illustrations.
   * No external images, fonts or rendering libraries.
   */

  const palettes = {
    sand: {
      wall: "#d9c7a8",
      dark: "#af9776",
      accent: "#75978a",
      sky: "#e7efeb",
      floor: "#c4b497"
    },
    teal: {
      wall: "#c8d9d1",
      dark: "#8aa99d",
      accent: "#4f796e",
      sky: "#eaf0eb",
      floor: "#c2b59d"
    },
    clay: {
      wall: "#e4c9b6",
      dark: "#bc9883",
      accent: "#718a83",
      sky: "#e9eddf",
      floor: "#cdb89d"
    },
    cream: {
      wall: "#e6ddca",
      dark: "#b7ac91",
      accent: "#65857b",
      sky: "#e7eeeb",
      floor: "#d0c2a6"
    }
  };

  function illustration(photo, listing) {
    const palette = palettes[photo.palette] || palettes.sand;

    const svg = svgEl("svg", {
      viewBox: "0 0 640 400",
      role: "img",
      "aria-label": photo.alt || "رسم توضيحي للعقار",
      class: "property-illustration",
      preserveAspectRatio: "xMidYMid slice"
    });

    function add(tag, attrs) {
      const child = svgEl(tag, attrs);
      svg.append(child);
      return child;
    }

    function rect(x, y, w, h, fill, radius) {
      add("rect", {
        x: x,
        y: y,
        width: w,
        height: h,
        fill: fill,
        rx: radius || 0
      });
    }

    function path(d, fill) {
      add("path", {
        d: d,
        fill: fill
      });
    }

    function circle(cx, cy, r, fill) {
      add("circle", {
        cx: cx,
        cy: cy,
        r: r,
        fill: fill
      });
    }

    const scene = photo.scene || "exterior";

    rect(0, 0, 640, 400, palette.sky);

    if (scene === "interior") {
      rect(0, 0, 640, 275, palette.wall);
      rect(0, 275, 640, 125, palette.floor);

      rect(365, 40, 205, 190, "#f8f6ed", 4);
      rect(376, 51, 183, 168, "#c3ddd8");

      rect(464, 51, 8, 168, "#f8f6ed");
      rect(376, 132, 183, 8, "#f8f6ed");

      rect(95, 196, 244, 91, palette.accent, 12);
      rect(85, 240, 264, 73, palette.accent, 10);
      rect(78, 221, 33, 87, palette.dark, 9);
      rect(324, 221, 33, 87, palette.dark, 9);

      rect(115, 252, 202, 17, "#dce3d7", 5);
      rect(106, 307, 12, 22, "#6c6556");
      rect(313, 307, 12, 22, "#6c6556");

      rect(390, 295, 139, 22, palette.dark, 5);
      rect(405, 315, 10, 36, "#776d5b");
      rect(504, 315, 10, 36, "#776d5b");

      rect(36, 271, 37, 50, "#a58d70", 4);
      circle(54, 240, 29, "#779386");
      circle(34, 254, 18, "#8ca597");
      circle(71, 257, 19, "#698779");

    } else if (scene === "kitchen") {
      rect(0, 0, 640, 300, palette.wall);
      rect(0, 300, 640, 100, palette.floor);

      rect(365, 38, 175, 151, "#f8f6ed", 3);
      rect(375, 48, 155, 131, "#c8ded7");
      rect(448, 48, 8, 131, "#f8f6ed");

      for (let i = 0; i < 4; i++) {
        rect(
          42 + i * 76, 45, 69, 110,
          palette.accent, 3
        );

        rect(
          96 + i * 76, 94, 5, 20,
          "#e1ded0", 2
        );
      }

      rect(28, 228, 584, 21, "#eee9dc", 4);

      for (let i = 0; i < 6; i++) {
        rect(
          38 + i * 96, 249, 88, 91,
          palette.dark, 3
        );

        rect(
          70 + i * 96, 260, 24, 5,
          "#e8e5db", 2
        );
      }

      rect(390, 229, 102, 10, "#899b97", 4);

      add("path", {
        d: "M441 229v-35q0-20 18-20v10",
        stroke: "#65746e",
        "stroke-width": 7,
        fill: "none"
      });

    } else if (scene === "land") {
      rect(0, 205, 640, 195, palette.floor);

      path(
        "M0 245 L135 210 L595 210 L640 240 Z",
        palette.dark
      );

      path(
        "M115 400 L212 237 L470 237 L578 400 Z",
        "#e7d9ba"
      );

      add("path", {
        d: "M115 400L212 237H470L578 400",
        fill: "none",
        stroke: "#ffffff",
        "stroke-width": 4,
        "stroke-dasharray": "12 8"
      });

      rect(30, 143, 110, 88, palette.wall);
      rect(500, 124, 115, 106, palette.wall);

      circle(95, 115, 39, "#91a99a");
      circle(556, 98, 35, "#91a99a");

    } else if (scene === "aerial") {
      /* Top-down placeholder, like a satellite view. */
      rect(0, 0, 640, 400, "#a9b58a");
      rect(0, 0, 250, 170, "#c4b783");
      rect(250, 0, 390, 120, "#8fa273");
      rect(0, 170, 200, 230, "#8fa273");
      rect(430, 120, 210, 280, "#bfae7d");
      rect(200, 250, 230, 150, "#9db07f");
      path("M0 300 L640 190 L640 218 L0 330 Z", "#d9d3c0");
      path("M300 0 L330 0 L350 400 L318 400 Z", "#d9d3c0");
      circle(70, 60, 22, "#6f8a5f");
      circle(560, 70, 26, "#6f8a5f");
      circle(520, 330, 20, "#6f8a5f");
      circle(130, 360, 18, "#6f8a5f");
    } else if (scene === "street") {
      rect(0, 285, 640, 115, "#b8bcb2");

      path(
        "M260 400 L300 220 L375 220 L470 400 Z",
        "#d9d9d1"
      );

      rect(0, 75, 205, 226, palette.wall);
      rect(435, 65, 205, 245, palette.dark);

      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 2; col++) {
          rect(
            20 + col * 94,
            98 + row * 66,
            64, 43, "#f5f3e9", 3
          );

          rect(
            455 + col * 94,
            88 + row * 72,
            64, 47, "#dce7df", 3
          );
        }
      }

      rect(225, 202, 54, 82, palette.accent);
      rect(384, 194, 40, 90, palette.wall);

    } else if (scene === "shop") {
      rect(0, 0, 640, 320, palette.wall);
      rect(0, 320, 640, 80, palette.floor);

      rect(76, 60, 488, 65, palette.accent, 5);
      rect(76, 134, 488, 191, "#b8d0ca", 4);

      rect(88, 146, 220, 166, "#d6e7e1");
      rect(320, 146, 232, 166, "#d6e7e1");

      rect(308, 134, 12, 191, "#f4f1e7");
      rect(434, 134, 10, 191, "#f4f1e7");
      rect(76, 224, 488, 8, "#f4f1e7");

      rect(451, 239, 7, 34, "#59746a", 2);

    } else {
      rect(0, 306, 640, 94, palette.floor);

      const house = listing.propertyType === "house";
      const top = house ? 125 : 46;
      const left = house ? 125 : 150;
      const width = house ? 390 : 340;
      const height = 316 - top;

      rect(
        left, top, width, height,
        palette.wall, 3
      );

      if (house) {
        path(
          "M100 132 L320 42 L540 132 Z",
          palette.dark
        );
      } else {
        rect(
          left - 12, top, width + 24, 14,
          palette.dark, 2
        );
      }

      const floors = house ? 2 : 3;

      for (let row = 0; row < floors; row++) {
        for (let col = 0; col < 3; col++) {
          const x = left + 28 +
            col * ((width - 56) / 3);

          const y = top + 25 + row * 64;

          rect(x, y, 61, 43, "#f8f5eb", 3);
          rect(x + 5, y + 5, 51, 33, "#a5c3bc", 2);
          rect(x + 29, y + 5, 4, 33, "#f8f5eb");
        }
      }

      rect(295, 259, 53, 57, palette.accent, 2);

      rect(72, 267, 12, 65, "#9a8b6e");
      circle(78, 244, 36, "#779386");
      circle(60, 259, 22, "#94ab9c");

      rect(552, 269, 12, 64, "#9a8b6e");
      circle(558, 242, 36, "#779386");
      circle(577, 263, 22, "#94ab9c");
    }

    if (listing.sample === true) {
      rect(12, 357, 185, 31, "#f8f4e9", 5);

      const label = add("text", {
        x: 104,
        y: 378,
        fill: "#43584e",
        "font-size": 15,
        "font-family": "Tahoma, Arial, sans-serif",
        "text-anchor": "middle",
        direction: "rtl"
      });

      label.textContent = "رسم توضيحي فقط";
    }

    return svg;
  }

  /*
   * A neutral missing-photo panel.
   * Never replace a missing real photograph with a
   * realistic-looking fictional property illustration.
   */

  function missingPhoto() {
    const svg = svgEl("svg", {
      viewBox: "0 0 640 400",
      role: "img",
      "aria-label": "الصورة مش متاحة دلوقتي",
      class: "property-illustration"
    });

    svg.append(
      svgEl("rect", {
        x: 0,
        y: 0,
        width: 640,
        height: 400,
        fill: "#f5f0e6"
      }),
      svgEl("rect", {
        x: 280,
        y: 122,
        width: 80,
        height: 62,
        rx: 7,
        fill: "none",
        stroke: "#75978a",
        "stroke-width": 3
      }),
      svgEl("circle", {
        cx: 301,
        cy: 140,
        r: 7,
        fill: "#75978a"
      }),
      svgEl("path", {
        d: "M283 173l20-19 18 16 15-22 21 25",
        stroke: "#75978a",
        "stroke-width": 3,
        fill: "none"
      })
    );

    const label = svgEl("text", {
      x: 320,
      y: 228,
      fill: "#43584e",
      "font-size": 21,
      "font-family": "Tahoma, Arial, sans-serif",
      "text-anchor": "middle",
      direction: "rtl"
    });

    label.textContent = "الصورة مش متاحة دلوقتي";

    svg.append(label);

    return svg;
  }

  /*
   * Optional parcel boundary for land listings.
   * photo.parcel = { outline: [[x, y], ...] } with x and y as
   * percentages (0-100) of the photo. The photo must be 16:10
   * so the outline lines up with the picture.
   */
  function parcelOutline(parcel) {
    if (!parcel || !Array.isArray(parcel.outline)) return null;

    const points = parcel.outline;

    if (
      points.length < 3 ||
      points.length > 60 ||
      !points.every(function (pt) {
        return Array.isArray(pt) &&
          pt.length === 2 &&
          pt.every(function (n) {
            return typeof n === "number" && n >= 0 && n <= 100;
          });
      })
    ) {
      return null;
    }

    const svg = svgEl("svg", {
      viewBox: "0 0 100 100",
      preserveAspectRatio: "none",
      class: "parcel-outline",
      "aria-hidden": "true",
      focusable: "false"
    });

    svg.append(
      svgEl("polygon", {
        points: points.map(function (pt) {
          return pt[0] + "," + pt[1];
        }).join(" "),
        class: "parcel-shape"
      })
    );

    return svg;
  }

  function photoElement(photo, listing, eager) {
    const base = basePhotoElement(photo, listing, eager);
    const outline = photo ? parcelOutline(photo.parcel) : null;

    if (!outline) return base;

    const frame = el("span", "parcel-frame");

    frame.append(base, outline);

    return frame;
  }

  function basePhotoElement(photo, listing, eager) {
    const image = photo || {
      scene: "exterior",
      palette: "sand",
      alt: "رسم توضيحي للعقار"
    };

    if (listing.sample === true) {
      return illustration(image, listing);
    }

    if (
      typeof image.src === "string" &&
      /^\/assets\/properties\/[a-zA-Z0-9_./-]+\.(webp|jpg|jpeg|png)$/i
        .test(image.src) &&
      !image.src.includes("..")
    ) {
      const img = el("img", "property-photo");

      img.src = image.src;
      img.alt = image.alt || listing.title;
      img.width = 640;
      img.height = 400;
      img.loading = eager ? "eager" : "lazy";
      img.decoding = "async";

      img.addEventListener("error", function () {
        img.replaceWith(missingPhoto());
      }, { once: true });

      return img;
    }

    return missingPhoto();
  }

  /*
   * Exactly two anchors per card:
   *
   * 1. A single stretched property details link.
   * 2. The separate WhatsApp enquiry link.
   *
   * The image is no longer wrapped in another anchor.
   * The title anchor covers the rest of the card through
   * its CSS pseudo-element.
   */

  function renderCard(listing, config, index) {
    const card = el("article", "property-card");
    const media = el("div", "card-media");

    if (listing.propertyType === "land") {
      card.classList.add("property-card-land");
    }

    media.append(
      photoElement(
        Array.isArray(listing.photos)
          ? listing.photos[0]
          : null,
        listing,
        index < 3
      )
    );

    if (listing.sample === true) {
      media.append(
        el("span", "sample-ribbon", "نموذج تجريبي")
      );
    }

    if (
      Array.isArray(listing.photos) &&
      listing.photos[0] &&
      parcelOutline(listing.photos[0].parcel)
    ) {
      media.append(
        el("span", "parcel-tag", "حدود القطعة")
      );
    }

    const body = el("div", "card-body");
    const badges = el("div", "badge-row");

    /*
     * Sample status is always shown.
     * Preview status is an additional display-only badge.
     */

    badges.append(
      listingBadges(listing),
      el(
        "span",
        "badge badge-neutral",
        dealTypes[listing.deal]
      )
    );

    const price = el(
      "p",
      "card-price",
      formatPrice(listing)
    );

    const heading = el("h3", "card-title");

    const mainLink = el(
      "a",
      "card-main-link",
      listing.title
    );

    mainLink.href = listingURL(listing);

    mainLink.setAttribute(
      "aria-label",
      "شوف تفاصيل " + listing.title +
        (listing.sample ? "، نموذج تجريبي" : "")
    );

    heading.append(mainLink);

    const location = el(
      "p",
      "card-location",
      getDistrictName(
        config,
        listing.city,
        listing.district
      ) + " · " +
      getCity(config, listing.city).name
    );

    const summary = el("div", "property-summary");

    summary.append(propertySummary(listing));

    const meta = el(
      "time",
      "card-meta",
      "اتضاف " + relativeDate(listing.addedAt)
    );

    meta.dateTime = listing.addedAt;
    meta.title = formatDate(listing.addedAt);

    const actions = el("div", "card-actions");

    const contact = el(
      "a",
      "button button-whatsapp",
      listing.sample
        ? "استفسر عن النموذج على ماسنجر"
        : "تواصل على ماسنجر"
    );

    contact.setAttribute(
      "aria-label",
      (
        listing.sample
          ? "استفسر عن النموذج "
          : "تواصل بخصوص "
      ) + listing.title + " على ماسنجر"
    );

    bindWhatsApp(
      contact,
      config,
      listingMessage(listing, config)
    );

    actions.append(contact);

    body.append(
      badges,
      price,
      heading,
      location,
      summary,
      meta,
      actions
    );

    card.append(media, body);

    return card;
  }

  function applyCity(config, cityId) {
    const city = getCity(config, cityId);

    document.querySelectorAll("[data-city-name]")
      .forEach(function (element) {
        element.textContent = city.name;
      });
  }

  function updateMobileContact() {
    const bar = document.getElementById("mobile-contact");

    if (!bar) return;

    const link = bar.querySelector("a");

    const ready = link &&
      link.href.startsWith("https://m.me/");

    bar.hidden = !ready;

    document.body.classList.toggle(
      "has-mobile-contact",
      Boolean(ready)
    );
  }

  async function initCommon() {
    document.querySelectorAll("[data-year]")
      .forEach(function (element) {
        element.textContent = arabicDigits(
          new Date().getFullYear()
        );
      });

    try {
      const config = await getConfig();

      const cityId = new URLSearchParams(
        location.search
      ).get("city");

      applyCity(
        config,
        cityId || config.defaultCity
      );

      document.querySelectorAll("[data-wa]")
        .forEach(function (element) {
          const key = element.dataset.wa;

          const message = config.messages[key] ||
            config.messages.general;

          bindWhatsApp(element, config, message);
        });

      document.querySelectorAll("[data-contact-text]")
        .forEach(function (element) {
          element.textContent = config.contactText;
        });

      document.querySelectorAll("[data-contact-status]")
        .forEach(function (element) {
          element.textContent =
            "هيتفتح ماسنجر على صفحة واضح، واكتب سؤالك هناك.";
        });

      updateMobileContact();

    } catch (error) {
      console.error("Wadeh configuration:", error);

      document.querySelectorAll("[data-contact-status]")
        .forEach(function (element) {
          element.textContent =
            "التواصل مش متاح دلوقتي. جرّب تحدّث الصفحة.";
        });
    }
  }

  window.Wadeh = Object.freeze({
    propertyTypes,
    dealTypes,
    verificationSteps,
    hasOwn,
    loadJSON,
    getConfig,
    getCity,
    getDistrictName,
    getListings,
    normalizeDigits,
    arabicDigits,
    formatNumber,
    formatDecimal,
    formatDate,
    relativeDate,
    formatPrice,
    roomsLabel,
    bathroomsLabel,
    el,
    svgEl,
    setText,
    show,
    fillSelect,
    setSelectValue,
    isVerified,
    isVerificationPreview,
    whatsappURL,
    bindWhatsApp,
    listingMessage,
    listingURL,
    badgeFor,
    previewBadge,
    listingBadges,
    propertySummary,
    photoElement,
    renderCard,
    applyCity,
    updateMobileContact
  });

  initCommon();
})();
