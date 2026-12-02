(function () {
  "use strict";

  const W = window.Wadeh;

  const dialog = document.getElementById("lightbox");
  const galleryFrame = document.getElementById("gallery-frame");
  const galleryOpen = document.getElementById("gallery-open");
  const galleryImage = document.getElementById("gallery-image");
  const thumbnails = document.getElementById("gallery-thumbnails");
  const lightboxImage = document.getElementById("lightbox-image");

  let config;
  let listing;
  let photos = [];
  let currentPhoto = 0;
  let suppressClickUntil = 0;

  function setMeta(property, content) {
    const meta = document.querySelector(
      'meta[property="' + property + '"]'
    );

    if (meta) {
      meta.content = content;
    }
  }

  /*
   * The page has exactly ONE h1 in the DOM.
   * It is never removed or duplicated.
   */

  function setPageState(state) {
    W.show("detail-loading", state === "loading");
    W.show("detail-not-found", state === "not-found");
    W.show("detail-error", state === "error");
    W.show("listing-detail", state === "ready");

    const ready = state === "ready";

    W.show("share-button", ready);
    W.show("detail-badges", ready);
    W.show("detail-location", ready);

    W.show(
      "detail-sample-notice",
      ready && listing && listing.sample === true
    );

    if (state === "loading") {
      W.setText("detail-title", "تفاصيل العقار");

    } else if (state === "not-found") {
      W.setText(
        "detail-title",
        "العقار ده مش موجود."
      );

      document.title = "العقار مش موجود | واضح";

    } else if (state === "error") {
      W.setText(
        "detail-title",
        "مقدرناش نحمّل العقار."
      );

      document.title = "مشكلة في تحميل العقار | واضح";
    }

    if (!ready) {
      W.show("mobile-contact", false);

      document.body.classList.remove(
        "has-mobile-contact"
      );
    }
  }

  function renderGallery() {
    photos = Array.isArray(listing.photos) &&
      listing.photos.length
        ? listing.photos
        : [{
            scene: "exterior",
            palette: "sand",
            alt: "رسم توضيحي للعقار"
          }];

    currentPhoto = 0;

    thumbnails.replaceChildren();

    photos.forEach(function (photo, index) {
      const button = W.el("button", "gallery-thumb");

      button.type = "button";

      button.setAttribute(
        "aria-label",
        "اعرض الصورة رقم " +
          W.formatNumber(index + 1) +
          " — " + (photo.alt || "")
      );

      button.setAttribute(
        "aria-pressed",
        "false"
      );

      button.append(
        W.photoElement(photo, listing, false)
      );

      button.addEventListener("click", function () {
        selectPhoto(index);
      });

      thumbnails.append(button);
    });

    [
      "gallery-prev",
      "gallery-next",
      "lightbox-prev",
      "lightbox-next"
    ].forEach(function (id) {
      W.show(id, photos.length > 1);
    });

    thumbnails.hidden = photos.length <= 1;

    selectPhoto(0);
  }

  function selectPhoto(index) {
    if (!photos.length) return;

    currentPhoto =
      ((index % photos.length) + photos.length) %
      photos.length;

    const photo = photos[currentPhoto];

    galleryImage.replaceChildren(
      W.photoElement(photo, listing, true)
    );

    const counter =
      W.formatNumber(currentPhoto + 1) +
      " / " +
      W.formatNumber(photos.length);

    W.setText("gallery-counter", counter);
    W.setText("lightbox-counter", counter);

    galleryOpen.setAttribute(
      "aria-label",
      "كبّر الصورة رقم " +
        W.formatNumber(currentPhoto + 1) +
        " — " + (photo.alt || "")
    );

    Array.from(thumbnails.children)
      .forEach(function (button, buttonIndex) {
        button.setAttribute(
          "aria-pressed",
          String(buttonIndex === currentPhoto)
        );
      });

    if (dialog.open) {
      lightboxImage.replaceChildren(
        W.photoElement(photo, listing, true)
      );
    }
  }

  function openLightbox() {
    if (
      !listing ||
      !photos.length ||
      Date.now() < suppressClickUntil
    ) {
      return;
    }

    if (typeof dialog.showModal !== "function") {
      W.setText(
        "share-status",
        "المتصفح ده مش بيدعم تكبير الصور."
      );

      return;
    }

    lightboxImage.replaceChildren(
      W.photoElement(
        photos[currentPhoto],
        listing,
        true
      )
    );

    if (!dialog.open) {
      dialog.showModal();

      document.body.classList.add(
        "dialog-open"
      );

      document.getElementById("lightbox-close").focus();
    }
  }

  function closeLightbox() {
    if (dialog.open) {
      dialog.close();
    }
  }

  function attachSwipe(element) {
    let startX = 0;
    let startY = 0;
    let tracking = false;

    element.addEventListener("touchstart", function (event) {
      if (
        event.touches.length !== 1 ||
        event.target.closest(
          ".gallery-arrow, .lightbox-controls"
        )
      ) {
        tracking = false;
        return;
      }

      startX = event.touches[0].clientX;
      startY = event.touches[0].clientY;
      tracking = true;

    }, { passive: true });

    element.addEventListener("touchend", function (event) {
      if (
        !tracking ||
        !event.changedTouches.length
      ) {
        return;
      }

      tracking = false;

      const touch = event.changedTouches[0];

      const dx = touch.clientX - startX;
      const dy = touch.clientY - startY;

      if (
        photos.length > 1 &&
        Math.abs(dx) >= 45 &&
        Math.abs(dx) > Math.abs(dy) * 1.3
      ) {
        suppressClickUntil = Date.now() + 450;

        selectPhoto(
          currentPhoto + (dx > 0 ? 1 : -1)
        );
      }

    }, { passive: true });

    element.addEventListener("touchcancel", function () {
      tracking = false;

    }, { passive: true });
  }

  function renderFacts() {
    const facts = [
      [
        "نوع العقار",
        W.propertyTypes[listing.propertyType]
      ],
      [
        "نوع العرض",
        W.dealTypes[listing.deal]
      ],
      [
        "المساحة",
        W.formatNumber(listing.area) + " م²"
      ]
    ];

    if (Number.isFinite(listing.rooms)) {
      facts.push([
        "عدد الغرف",
        W.formatNumber(listing.rooms)
      ]);
    }

    if (Number.isFinite(listing.bathrooms)) {
      facts.push([
        "عدد الحمامات",
        W.formatNumber(listing.bathrooms)
      ]);
    }

    if (listing.floor) {
      facts.push(["الدور", listing.floor]);
    }

    if (listing.finish) {
      facts.push(["التشطيب", listing.finish]);
    }

    if (typeof listing.furnished === "boolean") {
      facts.push([
        "الفرش",
        listing.furnished
          ? "مفروش"
          : "من غير فرش"
      ]);
    }

    facts.push([
      "السعر المطلوب",
      W.formatPrice(listing)
    ]);

    const body = document.getElementById("facts-body");

    const fragment = document.createDocumentFragment();

    facts.forEach(function ([label, value]) {
      const row = W.el("tr");
      const heading = W.el("th", "", label);
      const cell = W.el("td", "", value);

      heading.scope = "row";

      row.append(heading, cell);
      fragment.append(row);
    });

    body.replaceChildren(fragment);
  }

  function renderMobileSummary() {
    W.setText(
      "mobile-detail-price",
      W.formatPrice(listing)
    );

    W.setText(
      "mobile-detail-area",
      W.formatNumber(listing.area) + " م²"
    );

    const hasRooms = Number.isFinite(listing.rooms);

    W.show("mobile-detail-rooms", hasRooms);

    W.setText(
      "mobile-detail-rooms",
      hasRooms
        ? W.roomsLabel(listing.rooms)
        : ""
    );
  }

  /*
   * Keep genuine verification and demonstration preview
   * completely separate.
   *
   * A preview never modifies listing.verification,
   * listing.verified, or any real verification data.
   */

  function renderVerification() {
    const status = document.getElementById(
      "verification-status"
    );

    const checks = document.getElementById(
      "verification-checks"
    );

    const verified = W.isVerified(listing);

    const preview = W.isVerificationPreview(
      listing
    );

    status.replaceChildren(
      W.listingBadges(listing)
    );

    W.show(
      "verification-preview-notice",
      preview
    );

    if (listing.sample === true && !preview) {
      status.append(
        W.el(
          "p",
          "muted",
          "دي الخطوات اللي بنعملها قبل نشر أي عقار حقيقي. النموذج ده مخضعش للتحقق."
        )
      );
    }

    const fragment = document.createDocumentFragment();

    W.verificationSteps.forEach(function (step) {
      const completed = verified &&
        listing.verification[step.key] === true;

      const row = W.el("li");

      let mark;
      let label;

      if (completed) {
        mark = W.el(
          "span",
          "check-mark",
          "✓"
        );

        label = W.el(
          "span",
          "",
          step.label + " — تمت المراجعة"
        );

      } else if (preview) {
        mark = W.el(
          "span",
          "preview-mark",
          "✓"
        );

        label = W.el(
          "span",
          "",
          step.label + " — مثال توضيحي"
        );

      } else {
        mark = W.el(
          "span",
          "pending-mark",
          "○"
        );

        label = W.el(
          "span",
          "",
          step.label + " — متعملتش"
        );
      }

      mark.setAttribute(
        "aria-hidden",
        "true"
      );

      row.append(mark, label);
      fragment.append(row);
    });

    checks.replaceChildren(fragment);

    if (verified) {
      W.setText(
        "verification-date",
        "تاريخ التحقق: " +
          W.formatDate(listing.verification.date)
      );

    } else if (preview) {
      W.setText(
        "verification-date",
        "تاريخ توضيحي فقط: " +
          W.formatDate(
            listing.previewVerificationDate
          )
      );

    } else {
      W.setText(
        "verification-date",
        "مفيش تاريخ تحقق حقيقي للنموذج ده."
      );
    }
  }

  function renderContact() {
    const contact = document.getElementById(
      "owner-contact"
    );

    const mobileContact = document.getElementById(
      "mobile-owner-contact"
    );

    const message = W.listingMessage(
      listing,
      config
    );

    const label = listing.sample === true
      ? "استفسر عن النموذج على ماسنجر"
      : "اطلب التواصل مع المالك";

    contact.textContent = label;

    mobileContact.textContent = label;

    W.bindWhatsApp(
      contact,
      config,
      message
    );

    W.bindWhatsApp(
      mobileContact,
      config,
      message
    );

    W.setText(
      "contact-explanation",
      listing.sample === true
        ? "ده نموذج للتجربة، ومفيش مالك حقيقي للإعلان. الزر هيوصلك بفريق واضح."
        : "كلم فريق واضح عشان يوصلك بالمالك مباشرة، من غير عمولة."
    );

    W.bindWhatsApp(
      document.getElementById("report-listing"),
      config,
      [
        "أهلاً بفريق واضح،",
        "عايز أبلغ عن مشكلة في الإعلان:",
        "رقم الإعلان: " + listing.id,
        "العقار: " + listing.title,
        "تفاصيل المشكلة: "
      ].join("\n")
    );
  }

  function renderSimilar(allListings) {
    /*
     * Keep real listings and fictional listings separate
     * in the similar-properties section.
     */

    const candidates = allListings.filter(function (item) {
      return item.id !== listing.id &&
        item.city === listing.city &&
        item.sample === listing.sample;
    });

    function score(item) {
      let points = 0;

      if (
        item.propertyType === listing.propertyType
      ) {
        points += 4;
      }

      if (item.deal === listing.deal) {
        points += 3;
      }

      if (item.district === listing.district) {
        points += 2;
      }

      return points;
    }

    candidates.sort(function (a, b) {
      return score(b) - score(a) ||
        new Date(b.addedAt) - new Date(a.addedAt);
    });

    const similar = candidates.slice(0, 3);

    const container = document.getElementById(
      "similar-listings"
    );

    const fragment = document.createDocumentFragment();

    similar.forEach(function (item, index) {
      fragment.append(
        W.renderCard(item, config, index)
      );
    });

    container.replaceChildren(fragment);

    W.show(
      "similar-empty",
      similar.length === 0
    );
  }

  function render(allListings) {
    const city = W.getCity(
      config,
      listing.city
    );

    const district = W.getDistrictName(
      config,
      listing.city,
      listing.district
    );

    const fullLocation =
      city.name + " · " +
      district + " · " +
      listing.street;

    W.applyCity(config, listing.city);

    document.title =
      listing.title +
      (
        listing.sample
          ? " — نموذج تجريبي"
          : ""
      ) +
      " | " + config.siteName;

    setMeta(
      "og:title",
      document.title
    );

    setMeta(
      "og:description",
      listing.title + " — " +
      W.formatPrice(listing) + " — " +
      district +
      (
        listing.sample
          ? " — نموذج تجريبي فقط"
          : ""
      )
    );

    const cityURL =
      "/?city=" + encodeURIComponent(listing.city);

    document.getElementById(
      "back-to-listings"
    ).href = cityURL;

    document.getElementById(
      "all-similar-link"
    ).href = cityURL;

    W.setText(
      "breadcrumb-current",
      listing.title
    );

    W.setText(
      "detail-title",
      listing.title
    );

    W.setText(
      "detail-location",
      fullLocation
    );

    W.setText(
      "mobile-detail-location",
      fullLocation
    );

    W.setText(
      "detail-description",
      listing.description
    );

    W.setText(
      "detail-deal",
      W.dealTypes[listing.deal]
    );

    W.setText(
      "detail-price",
      W.formatPrice(listing)
    );

    W.setText("location-city", city.name);
    W.setText("location-district", district);
    W.setText("location-street", listing.street);

    W.setText("detail-id", listing.id);

    W.setText(
      "detail-added",
      W.formatDate(listing.addedAt)
    );

    W.setText(
      "detail-unit-price",
      listing.deal === "sale"
        ? W.formatNumber(
            listing.price / listing.area
          ) + " جنيه / م²"
        : "الإيجار المطلوب كل شهر"
    );

    document.getElementById("detail-badges")
      .replaceChildren(
        W.listingBadges(listing)
      );

    document.getElementById("detail-summary")
      .replaceChildren(
        W.propertySummary(listing)
      );

    renderMobileSummary();
    renderGallery();
    renderFacts();
    renderVerification();
    renderContact();
    renderSimilar(allListings);

    setPageState("ready");

    W.updateMobileContact();
  }

  async function shareListing() {
    if (!listing) return;

    const shareURL = new URL(
      W.listingURL(listing),
      location.origin
    );

    const data = {
      title: document.title,
      text: listing.sample
        ? "شوف النموذج التجريبي ده على واضح"
        : "شوف العقار ده على واضح",
      url: shareURL.href
    };

    try {
      if (typeof navigator.share === "function") {
        await navigator.share(data);
        return;
      }
    } catch (error) {
      if (error.name === "AbortError") return;
    }

    /*
     * If native sharing fails, still attempt clipboard
     * copying before showing the manual copy field.
     */

    try {
      if (
        navigator.clipboard &&
        window.isSecureContext
      ) {
        await navigator.clipboard.writeText(
          data.url
        );

        W.setText(
          "share-status",
          "نسخنا رابط العقار."
        );

        return;
      }

    } catch (error) {
      if (error.name === "AbortError") return;
    }

    const status = document.getElementById(
      "share-status"
    );

    const input = W.el("input");

    input.type = "text";
    input.value = data.url;
    input.readOnly = true;
    input.dir = "ltr";

    input.setAttribute(
      "aria-label",
      "رابط العقار للنسخ"
    );

    status.replaceChildren(
      document.createTextNode("انسخ الرابط ده: "),
      input
    );

    input.focus();
    input.select();
  }

  async function init() {
    listing = null;
    photos = [];

    setPageState("loading");

    try {
      config = await W.getConfig();

      const allListings = await W.getListings(
        config
      );

      const id = new URLSearchParams(
        location.search
      ).get("id");

      listing = allListings.find(
        item => item.id === id
      );

      if (!listing) {
        setPageState("not-found");
        return;
      }

      render(allListings);

    } catch (error) {
      console.error("Wadeh property detail:", error);

      setPageState("error");
    }
  }

  galleryOpen.addEventListener(
    "click",
    openLightbox
  );

  document.getElementById("gallery-prev")
    .addEventListener("click", function () {
      selectPhoto(currentPhoto - 1);
    });

  document.getElementById("gallery-next")
    .addEventListener("click", function () {
      selectPhoto(currentPhoto + 1);
    });

  document.getElementById("lightbox-prev")
    .addEventListener("click", function () {
      selectPhoto(currentPhoto - 1);
    });

  document.getElementById("lightbox-next")
    .addEventListener("click", function () {
      selectPhoto(currentPhoto + 1);
    });

  document.getElementById("lightbox-close")
    .addEventListener(
      "click",
      closeLightbox
    );

  dialog.addEventListener("close", function () {
    document.body.classList.remove(
      "dialog-open"
    );

    lightboxImage.replaceChildren();

    galleryOpen.focus();
  });

  dialog.addEventListener("click", function (event) {
    if (event.target === dialog) {
      closeLightbox();
    }
  });

  function handleGalleryKeys(event) {
    if (
      event.altKey ||
      event.ctrlKey ||
      event.metaKey
    ) {
      return;
    }

    if (event.key === "ArrowLeft") {
      event.preventDefault();

      selectPhoto(currentPhoto + 1);

    } else if (event.key === "ArrowRight") {
      event.preventDefault();

      selectPhoto(currentPhoto - 1);
    }
  }

  dialog.addEventListener(
    "keydown",
    handleGalleryKeys
  );

  galleryFrame.addEventListener(
    "keydown",
    handleGalleryKeys
  );

  thumbnails.addEventListener(
    "keydown",
    handleGalleryKeys
  );

  attachSwipe(galleryFrame);
  attachSwipe(lightboxImage);

  document.getElementById("share-button")
    .addEventListener(
      "click",
      shareListing
    );

  document.getElementById("detail-retry")
    .addEventListener(
      "click",
      init
    );

  init();
})();
