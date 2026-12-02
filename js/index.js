(function () {
  "use strict";

  const W = window.Wadeh;

  const form = document.getElementById("search-form");
  const city = document.getElementById("city");
  const deal = document.getElementById("deal");
  const property = document.getElementById("property");
  const district = document.getElementById("district");
  const rooms = document.getElementById("rooms");
  const maxPrice = document.getElementById("max-price");
  const sort = document.getElementById("sort");

  const grid = document.getElementById("listings-grid");
  const segments = document.getElementById("deal-segments");
  const advanced = document.getElementById("advanced-filters");
  const chips = document.getElementById("active-filters");
  const filterCount = document.getElementById("active-filter-count");

  const media = window.matchMedia("(min-width: 720px)");

  let config;
  let listings = [];
  let ready = false;

  let mobileDisclosureOpen = false;
  let desktopMode = media.matches;

  function fillDistricts() {
    const selectedCity = W.getCity(config, city.value);

    W.fillSelect(
      district,
      selectedCity.districts,
      "كل المناطق"
    );
  }

  function syncResponsiveLayout() {
    const nextDesktopMode = media.matches;

    if (nextDesktopMode && !desktopMode) {
      mobileDisclosureOpen = advanced.open;
    }

    desktopMode = nextDesktopMode;

    if (desktopMode) {
      advanced.open = true;
    } else {
      advanced.open = mobileDisclosureOpen;
    }
  }

  function enableResponsiveFilters() {
    document.body.classList.add("filters-enhanced");

    segments.hidden = false;

    document.getElementById("city-field")
      .classList.toggle(
        "single-city",
        config.cities.length === 1
      );

    syncResponsiveLayout();
  }

  function clearPriceError() {
    W.show("filter-error", false);

    maxPrice.removeAttribute("aria-invalid");
  }

  function showPriceError() {
    advanced.open = true;

    if (!media.matches) {
      mobileDisclosureOpen = true;
    }

    W.setText(
      "filter-error",
      "اكتب أقصى سعر بالأرقام، ويكون أكبر من صفر."
    );

    W.show("filter-error", true);

    maxPrice.setAttribute("aria-invalid", "true");
    maxPrice.focus();
  }

  function normalizePrice(value) {
    return W.normalizeDigits(value)
      .replace(/[\s,\u066C]/g, "")
      .trim();
  }

  function readURL() {
    const params = new URLSearchParams(location.search);

    W.setSelectValue(
      city,
      params.get("city") || config.defaultCity,
      config.defaultCity
    );

    fillDistricts();

    W.setSelectValue(
      deal,
      params.get("deal") || ""
    );

    W.setSelectValue(
      property,
      params.get("property") || ""
    );

    W.setSelectValue(
      district,
      params.get("district") || ""
    );

    W.setSelectValue(
      rooms,
      W.normalizeDigits(params.get("rooms") || "")
    );

    W.setSelectValue(
      sort,
      params.get("sort") || "newest",
      "newest"
    );

    const max = normalizePrice(params.get("max") || "");

    maxPrice.value =
      /^[0-9]{1,12}$/.test(max) && Number(max) > 0
        ? W.arabicDigits(max)
        : "";

    clearPriceError();

    syncSegments();
  }

  function readFilters() {
    const rawPrice = normalizePrice(maxPrice.value);

    clearPriceError();

    if (
      rawPrice &&
      (
        !/^[0-9]{1,12}$/.test(rawPrice) ||
        Number(rawPrice) <= 0
      )
    ) {
      showPriceError();
      return null;
    }

    return {
      city: city.value,
      deal: deal.value,
      property: property.value,
      district: district.value,
      rooms: rooms.value,
      max: rawPrice,
      sort: sort.value
    };
  }

  function syncSegments() {
    segments.querySelectorAll("[data-deal]")
      .forEach(function (button) {
        button.setAttribute(
          "aria-pressed",
          String(button.dataset.deal === deal.value)
        );
      });
  }

  function updateURL(filters) {
    const params = new URLSearchParams();

    Object.entries(filters)
      .forEach(function ([key, value]) {
        if (!value) return;

        if (
          key === "city" &&
          value === config.defaultCity
        ) {
          return;
        }

        if (
          key === "sort" &&
          value === "newest"
        ) {
          return;
        }

        params.set(key, value);
      });

    const query = params.toString();

    const newURL = location.pathname +
      (query ? "?" + query : "") +
      location.hash;

    if (
      newURL !==
      location.pathname + location.search + location.hash
    ) {
      history.pushState(null, "", newURL);
    }
  }

  function filterListings(filters) {
    return listings.filter(function (listing) {
      if (listing.city !== filters.city) {
        return false;
      }

      if (
        filters.deal &&
        listing.deal !== filters.deal
      ) {
        return false;
      }

      if (
        filters.property &&
        listing.propertyType !== filters.property
      ) {
        return false;
      }

      if (
        filters.district &&
        listing.district !== filters.district
      ) {
        return false;
      }

      if (
        filters.rooms &&
        (
          !Number.isFinite(listing.rooms) ||
          listing.rooms < Number(filters.rooms)
        )
      ) {
        return false;
      }

      if (
        filters.max &&
        listing.price > Number(filters.max)
      ) {
        return false;
      }

      return true;

    }).sort(function (a, b) {
      const newest =
        new Date(b.addedAt) - new Date(a.addedAt);

      if (filters.sort === "price-asc") {
        return a.price - b.price || newest;
      }

      if (filters.sort === "price-desc") {
        return b.price - a.price || newest;
      }

      return newest || a.id.localeCompare(b.id);
    });
  }

  function selectedOptionText(select) {
    return select.selectedOptions.length
      ? select.selectedOptions[0].textContent.trim()
      : "";
  }

  function makeFilterChip(key, label) {
    const chip = W.el("button", "filter-chip");

    chip.type = "button";
    chip.dataset.filter = key;

    chip.setAttribute(
      "aria-label",
      "شيل فلتر " + label
    );

    const text = W.el("span", "", label);
    const remove = W.el("span", "chip-remove", "×");

    remove.setAttribute("aria-hidden", "true");

    chip.append(text, remove);

    return chip;
  }

  function renderFilterChips(filters) {
    const entries = [];

    if (filters.deal) {
      entries.push([
        "deal",
        W.dealTypes[filters.deal]
      ]);
    }

    if (filters.property) {
      entries.push([
        "property",
        W.propertyTypes[filters.property]
      ]);
    }

    if (filters.district) {
      entries.push([
        "district",
        W.getDistrictName(
          config,
          filters.city,
          filters.district
        )
      ]);
    }

    if (filters.rooms) {
      entries.push([
        "rooms",
        selectedOptionText(rooms)
      ]);
    }

    if (filters.max) {
      entries.push([
        "max",
        "لحد " + W.formatNumber(Number(filters.max)) +
          " جنيه"
      ]);
    }

    const advancedCount = [
      filters.property,
      filters.district,
      filters.rooms,
      filters.max
    ].filter(Boolean).length;

    filterCount.textContent = W.formatNumber(
      advancedCount
    );

    filterCount.setAttribute(
      "aria-label",
      "عدد الفلاتر الإضافية: " +
        W.formatNumber(advancedCount)
    );

    filterCount.hidden = advancedCount === 0;

    const fragment = document.createDocumentFragment();

    entries.forEach(function ([key, label]) {
      fragment.append(
        makeFilterChip(key, label)
      );
    });

    chips.replaceChildren(fragment);

    chips.hidden = entries.length === 0;
  }

  function render(updateHistory) {
    if (!ready) return false;

    const filters = readFilters();

    if (!filters) return false;

    if (updateHistory) {
      updateURL(filters);
    }

    syncSegments();

    renderFilterChips(filters);

    W.applyCity(config, filters.city);

    const matches = filterListings(filters);
    const fragment = document.createDocumentFragment();

    matches.forEach(function (listing, index) {
      fragment.append(
        W.renderCard(listing, config, index)
      );
    });

    grid.replaceChildren(fragment);

    grid.setAttribute("aria-busy", "false");

    const count = matches.length;

    W.setText(
      "results-count",
      count === 0
        ? "مفيش نتائج"
        : "عدد النتائج: " + W.formatNumber(count)
    );

    W.show("empty-state", count === 0);
    W.show("load-error", false);

    W.show(
      "sample-notice",
      listings.some(function (listing) {
        return listing.city === filters.city &&
          listing.sample === true;
      })
    );

    document.title =
      "عقارات " +
      W.getCity(config, filters.city).name +
      " من المالك مباشرة | " +
      config.siteName;

    return true;
  }

  function closeMobileFilters() {
    if (!media.matches) {
      advanced.open = false;
      mobileDisclosureOpen = false;
    }
  }

  function focusDisclosure() {
    const summary = advanced.querySelector("summary");

    if (summary && !media.matches) {
      summary.focus({ preventScroll: true });
    } else {
      document.getElementById("clear-filters")
        .focus({ preventScroll: true });
    }
  }

  function resetFilters(moveFocus) {
    if (!ready) return;

    deal.value = "";
    property.value = "";
    district.value = "";
    rooms.value = "";
    maxPrice.value = "";
    sort.value = "newest";

    clearPriceError();

    render(true);
    closeMobileFilters();

    if (moveFocus) {
      focusDisclosure();
    }
  }

  function removeFilter(key, previousIndex) {
    const controls = {
      deal: deal,
      property: property,
      district: district,
      rooms: rooms,
      max: maxPrice
    };

    if (!W.hasOwn(controls, key)) return;

    controls[key].value = "";

    if (!render(true)) return;

    /*
     * Restore focus to a neighbouring chip instead of
     * losing keyboard focus when the chip is removed.
     */

    const remaining = chips.querySelectorAll(
      ".filter-chip"
    );

    if (remaining.length) {
      const nextIndex = Math.min(
        previousIndex,
        remaining.length - 1
      );

      remaining[nextIndex].focus({
        preventScroll: true
      });
    } else if (key === "deal" && !media.matches) {
      const allButton = segments.querySelector(
        '[data-deal=""]'
      );

      if (allButton) {
        allButton.focus({
          preventScroll: true
        });
      }
    } else {
      focusDisclosure();
    }
  }

  async function init() {
    ready = false;

    W.show("load-error", false);
    W.show("empty-state", false);

    grid.setAttribute("aria-busy", "true");

    W.setText(
      "results-count",
      "بنحمّل العقارات..."
    );

    try {
      config = await W.getConfig();

      listings = await W.getListings(config);

      W.fillSelect(
        city,
        config.cities,
        null
      );

      enableResponsiveFilters();

      readURL();

      ready = true;

      render(false);

    } catch (error) {
      console.error("Wadeh listings:", error);

      grid.replaceChildren();

      grid.setAttribute("aria-busy", "false");

      W.setText(
        "results-count",
        "مقدرناش نعرض العقارات"
      );

      W.show("load-error", true);
    }
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();

    if (render(true)) {
      closeMobileFilters();

      if (!media.matches) {
        focusDisclosure();
      }
    }
  });

  segments.addEventListener("click", function (event) {
    const button = event.target.closest(
      "button[data-deal]"
    );

    if (!button || !ready) return;

    deal.value = button.dataset.deal;

    syncSegments();

    render(true);
  });

  city.addEventListener("change", function () {
    if (!ready) return;

    fillDistricts();

    district.value = "";

    render(true);
  });

  [deal, property, district, rooms, sort]
    .forEach(function (control) {
      control.addEventListener("change", function () {
        render(true);
      });
    });

  maxPrice.addEventListener("input", function () {
    clearPriceError();
  });

  maxPrice.addEventListener("blur", function () {
    const value = normalizePrice(maxPrice.value);

    if (/^[0-9]{1,12}$/.test(value)) {
      maxPrice.value = W.arabicDigits(value);
    }
  });

  chips.addEventListener("click", function (event) {
    const chip = event.target.closest(
      "button[data-filter]"
    );

    if (!chip || !ready) return;

    const allChips = Array.from(
      chips.querySelectorAll(".filter-chip")
    );

    removeFilter(
      chip.dataset.filter,
      allChips.indexOf(chip)
    );
  });

  document.getElementById("clear-filters")
    .addEventListener("click", function () {
      resetFilters(false);
    });

  document.getElementById("mobile-clear-filters")
    .addEventListener("click", function () {
      resetFilters(true);
    });

  document.getElementById("empty-reset")
    .addEventListener("click", function () {
      resetFilters(true);
    });

  document.getElementById("retry-load")
    .addEventListener("click", init);

  advanced.addEventListener("toggle", function () {
    if (!media.matches) {
      mobileDisclosureOpen = advanced.open;
    }
  });

  if (typeof media.addEventListener === "function") {
    media.addEventListener(
      "change",
      syncResponsiveLayout
    );
  } else if (typeof media.addListener === "function") {
    media.addListener(syncResponsiveLayout);
  }

  window.addEventListener("popstate", function () {
    if (!ready) return;

    readURL();
    render(false);
  });

  init();
})();
