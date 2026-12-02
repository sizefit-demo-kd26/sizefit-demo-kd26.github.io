(function () {
  "use strict";

  const W = window.Wadeh;

  const city = document.getElementById("price-city");
  const district = document.getElementById("price-district");
  const property = document.getElementById("price-property");
  const metric = document.getElementById("chart-metric");

  const tableBody = document.getElementById("price-table-body");
  const cards = document.getElementById("price-mobile-cards");
  const chart = document.getElementById("price-chart");

  let config;
  let priceData;
  let ready = false;

  function fillDistricts() {
    W.fillSelect(
      district,
      W.getCity(config, city.value).districts,
      "كل المناطق"
    );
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
      district,
      params.get("district") || ""
    );

    W.setSelectValue(
      property,
      params.get("property") || ""
    );

    W.setSelectValue(
      metric,
      params.get("metric") || "sale",
      "sale"
    );
  }

  function updateURL() {
    const params = new URLSearchParams();

    if (city.value !== config.defaultCity) {
      params.set("city", city.value);
    }

    if (district.value) {
      params.set("district", district.value);
    }

    if (property.value) {
      params.set("property", property.value);
    }

    if (metric.value !== "sale") {
      params.set("metric", metric.value);
    }

    const query = params.toString();

    const url = location.pathname +
      (query ? "?" + query : "") +
      location.hash;

    if (
      url !==
      location.pathname + location.search + location.hash
    ) {
      history.pushState(null, "", url);
    }
  }

  function currentBoard() {
    return priceData.boards.find(function (board) {
      return board.city === city.value;
    });
  }

  function validPrice(value) {
    return typeof value === "number" &&
      Number.isFinite(value) &&
      value > 0;
  }

  function average(rows, key) {
    const values = rows
      .map(row => row[key])
      .filter(validPrice);

    if (!values.length) return null;

    return values.reduce(
      (sum, value) => sum + value,
      0
    ) / values.length;
  }

  function filteredRows(board) {
    if (
      !board ||
      !Array.isArray(board.rows)
    ) {
      return [];
    }

    return board.rows.filter(function (row) {
      if (
        district.value &&
        row.district !== district.value
      ) {
        return false;
      }

      if (
        property.value &&
        row.propertyType !== property.value
      ) {
        return false;
      }

      return W.hasOwn(
        W.propertyTypes,
        row.propertyType
      );
    });
  }

  function makeChange(current, previous) {
    if (
      !validPrice(current) ||
      !validPrice(previous)
    ) {
      const missing = W.el(
        "span",
        "change-flat",
        "—"
      );

      missing.setAttribute(
        "aria-label",
        "مفيش بيانات كفاية للمقارنة"
      );

      return missing;
    }

    const percentage = Math.round(
      ((current - previous) / previous) * 1000
    ) / 10;

    if (percentage === 0) {
      const flat = W.el(
        "span",
        "change-flat",
        "٠٪"
      );

      flat.setAttribute(
        "aria-label",
        "مفيش تغير عن الأسبوع اللي فات"
      );

      return flat;
    }

    const increasing = percentage > 0;

    const amount = W.formatDecimal(
      Math.abs(percentage)
    );

    const label =
      (increasing ? "↑ " : "↓ ") +
      amount +
      "٪";

    const span = W.el(
      "span",
      increasing
        ? "change-up"
        : "change-down",
      label
    );

    span.setAttribute(
      "aria-label",
      (increasing ? "زيادة " : "انخفاض ") +
        amount +
        " في المية عن الأسبوع اللي فات"
    );

    return span;
  }

  /*
   * Six-week history:
   *
   * board.historyWeeks contains six dates,
   * ordered from oldest to newest.
   *
   * row.history.salePerM2 and row.history.monthlyRent
   * contain six corresponding observations.
   *
   * null means unavailable.
   *
   * The final two observations must match the previous
   * and current prices. Inconsistent history is suppressed
   * instead of displaying a misleading chart.
   */

  function historyFor(row, key, board) {
    const values = row.history && row.history[key];

    const weeks = board && board.historyWeeks;

    if (
      !Array.isArray(values) ||
      !Array.isArray(weeks) ||
      values.length !== 6 ||
      weeks.length !== 6
    ) {
      return null;
    }

    const times = weeks.map(value =>
      new Date(value).getTime()
    );

    if (
      times.some(value => !Number.isFinite(value)) ||
      times.some(function (value, index) {
        return index > 0 &&
          value - times[index - 1] !== 604800000;
      }) ||
      weeks[5] !== board.updatedAt ||
      weeks[4] !== board.previousWeek
    ) {
      return null;
    }

    const previousKey = key === "salePerM2"
      ? "previousSalePerM2"
      : "previousMonthlyRent";

    if (
      values[4] !== row[previousKey] ||
      values[5] !== row[key]
    ) {
      return null;
    }

    if (
      values.some(value =>
        value !== null && !validPrice(value)
      )
    ) {
      return null;
    }

    if (
      values.filter(validPrice).length < 2
    ) {
      return null;
    }

    return values;
  }

  /*
   * Tiny SVG sparkline, with no library or external assets.
   *
   * The timeline reads from right to left:
   * oldest week on the right, newest week on the left.
   *
   * Missing weeks create gaps in the line.
   * Each series uses its own scale.
   */

  function makeSparkline(row, key, board) {
    const values = historyFor(row, key, board);

    if (!values) return null;

    const valid = values.filter(validPrice);

    const minimum = Math.min(...valid);
    const maximum = Math.max(...valid);

    const width = 80;
    const height = 24;
    const padding = 3;

    const svg = W.svgEl("svg", {
      viewBox: "0 0 80 24",
      width: width,
      height: height,
      class: "sparkline-svg",
      role: "img"
    });

    const unit = key === "salePerM2"
      ? " جنيه للمتر"
      : " جنيه في الشهر";

    const description = values.map(
      function (value, index) {
        return W.formatDate(
          board.historyWeeks[index]
        ) + ": " +
          (
            validPrice(value)
              ? W.formatNumber(value) + unit
              : "مفيش بيانات"
          );
      }
    ).join("، ");

    const prefix = board.sample === true
      ? "أسعار تجريبية خلال آخر ٦ أسابيع: "
      : "الأسعار خلال آخر ٦ أسابيع: ";

    svg.setAttribute(
      "aria-label",
      prefix + description
    );

    const title = W.svgEl("title");

    title.textContent = prefix + description;

    svg.append(title);

    svg.append(
      W.svgEl("path", {
        d: "M3 21H77",
        class: "sparkline-baseline",
        fill: "none"
      })
    );

    function point(value, index) {
      const x = width - padding -
        index * ((width - padding * 2) / 5);

      const y = maximum === minimum
        ? height / 2
        : height - padding -
          ((value - minimum) / (maximum - minimum)) *
          (height - padding * 2);

      return {
        x: x,
        y: y
      };
    }

    let d = "";
    let connected = false;

    values.forEach(function (value, index) {
      if (!validPrice(value)) {
        connected = false;
        return;
      }

      const p = point(value, index);

      d +=
        (connected ? " L" : " M") +
        p.x.toFixed(2) +
        " " +
        p.y.toFixed(2);

      connected = true;
    });

    svg.append(
      W.svgEl("path", {
        d: d.trim(),
        class: "sparkline-path"
      })
    );

    /*
     * Small points ensure isolated observations remain
     * visible even when neighbouring weeks are missing.
     */

    values.forEach(function (value, index) {
      if (!validPrice(value)) return;

      const p = point(value, index);

      svg.append(
        W.svgEl("circle", {
          cx: p.x.toFixed(2),
          cy: p.y.toFixed(2),
          r: index === 5 ? 2.4 : 1.25,
          class: "sparkline-dot"
        })
      );
    });

    const container = W.el("div", "sparkline");

    const label = W.el(
      "span",
      "sparkline-label",
      "آخر ٦ أسابيع"
    );

    container.append(label, svg);

    return container;
  }

  function makeTableMetric(row, key, board) {
    const cell = W.el("td");

    const value = W.el(
      "span",
      "table-metric-value",
      validPrice(row[key])
        ? W.formatNumber(row[key])
        : "—"
    );

    cell.append(value);

    const sparkline = makeSparkline(
      row,
      key,
      board
    );

    if (sparkline) {
      cell.append(sparkline);
    }

    return cell;
  }

  function makeChangeCell(current, previous) {
    const cell = W.el("td");

    cell.append(
      makeChange(current, previous)
    );

    return cell;
  }

  function renderTable(rows, board) {
    const fragment = document.createDocumentFragment();

    rows.forEach(function (row) {
      const tr = W.el("tr");
      const locationCell = W.el("td");

      locationCell.append(
        W.el(
          "strong",
          "",
          W.getDistrictName(
            config,
            city.value,
            row.district
          )
        ),
        W.el(
          "span",
          "street-name",
          row.street
        )
      );

      tr.append(
        locationCell,

        W.el(
          "td",
          "",
          W.propertyTypes[row.propertyType]
        ),

        makeTableMetric(
          row,
          "salePerM2",
          board
        ),

        makeChangeCell(
          row.salePerM2,
          row.previousSalePerM2
        ),

        makeTableMetric(
          row,
          "monthlyRent",
          board
        ),

        makeChangeCell(
          row.monthlyRent,
          row.previousMonthlyRent
        )
      );

      fragment.append(tr);
    });

    tableBody.replaceChildren(fragment);
  }

  function makeCardMetric(row, key, board) {
    const sale = key === "salePerM2";

    const previousKey = sale
      ? "previousSalePerM2"
      : "previousMonthlyRent";

    const block = W.el(
      "div",
      "price-card-metric"
    );

    const label = W.el(
      "span",
      "price-metric-label",
      sale
        ? "سعر المتر للبيع"
        : "الإيجار الشهري"
    );

    const amount = W.el(
      "strong",
      "price-metric-value",
      validPrice(row[key])
        ? W.formatNumber(row[key]) + " جنيه"
        : "مش متاح"
    );

    block.append(
      label,
      amount,
      makeChange(
        row[key],
        row[previousKey]
      )
    );

    const sparkline = makeSparkline(
      row,
      key,
      board
    );

    if (sparkline) {
      block.append(sparkline);
    }

    return block;
  }

  /*
   * Mobile cards contain all prices and weekly changes
   * without horizontal scrolling.
   */

  function renderCards(rows, board) {
    const fragment = document.createDocumentFragment();

    rows.forEach(function (row) {
      const card = W.el(
        "article",
        "price-card"
      );

      const header = W.el(
        "div",
        "price-card-header"
      );

      const heading = W.el(
        "h3",
        "",
        row.street
      );

      const meta = W.el(
        "div",
        "price-card-meta"
      );

      meta.append(
        W.el(
          "span",
          "",
          W.getDistrictName(
            config,
            city.value,
            row.district
          )
        ),
        W.el(
          "span",
          "price-type-chip",
          W.propertyTypes[row.propertyType]
        )
      );

      if (board.sample === true) {
        meta.append(
          W.el(
            "span",
            "badge badge-sample",
            "تجريبي"
          )
        );
      }

      header.append(
        heading,
        meta
      );

      card.append(
        header,
        makeCardMetric(
          row,
          "salePerM2",
          board
        ),
        makeCardMetric(
          row,
          "monthlyRent",
          board
        )
      );

      fragment.append(card);
    });

    cards.replaceChildren(fragment);
  }

  function renderChart(rows) {
    chart.replaceChildren();

    const key = metric.value === "rent"
      ? "monthlyRent"
      : "salePerM2";

    const grouped = new Map();

    rows.forEach(function (row) {
      if (!validPrice(row[key])) return;

      const groupName = district.value
        ? row.street
        : W.getDistrictName(
            config,
            city.value,
            row.district
          );

      if (!grouped.has(groupName)) {
        grouped.set(groupName, []);
      }

      grouped.get(groupName).push(row[key]);
    });

    const groups = Array.from(grouped.entries())
      .map(function ([name, values]) {
        return {
          name: name,
          value: values.reduce(
            (sum, value) => sum + value,
            0
          ) / values.length
        };
      })
      .sort((a, b) => b.value - a.value);

    W.show(
      "chart-empty",
      groups.length === 0
    );

    W.setText(
      "chart-description",
      "متوسط " +
        (
          metric.value === "rent"
            ? "الإيجار الشهري"
            : "سعر المتر للبيع"
        ) +
        " حسب " +
        (
          district.value
            ? "الشارع"
            : "المنطقة"
        ) +
        ". كل صف من الأسعار الظاهرة ليه نفس الوزن في حساب المتوسط."
    );

    if (!groups.length) return;

    const maximum = Math.max(
      ...groups.map(group => group.value)
    );

    const fragment = document.createDocumentFragment();

    groups.forEach(function (group) {
      const row = W.el(
        "div",
        "chart-row"
      );

      const label = W.el(
        "div",
        "chart-label"
      );

      label.append(
        W.el(
          "span",
          "",
          group.name
        ),
        W.el(
          "strong",
          "",
          W.formatNumber(group.value) +
            (
              metric.value === "rent"
                ? " جنيه / شهر"
                : " جنيه / م²"
            )
        )
      );

      const svg = W.svgEl("svg", {
        viewBox: "0 0 1000 18",
        preserveAspectRatio: "none",
        class: "chart-track",
        "aria-hidden": "true"
      });

      const width = group.value /
        maximum * 1000;

      svg.append(
        W.svgEl("rect", {
          x: 0,
          y: 0,
          width: 1000,
          height: 18,
          class: "bar-background"
        }),
        W.svgEl("rect", {
          x: 1000 - width,
          y: 0,
          width: width,
          height: 18,
          class: "bar-value"
        })
      );

      row.append(label, svg);

      fragment.append(row);
    });

    chart.append(fragment);
  }

  function renderHistoryRange(board, rows) {
    const available = Boolean(
      board &&
      rows.some(function (row) {
        return historyFor(
          row,
          "salePerM2",
          board
        ) || historyFor(
          row,
          "monthlyRent",
          board
        );
      })
    );

    W.show("history-range", available);

    if (!available) {
      W.setText("history-range", "");
      return;
    }

    const weeks = board.historyWeeks;

    W.setText(
      "history-range",
      (
        board.sample === true
          ? "تاريخ الأسعار التجريبي: "
          : "تاريخ الأسعار: "
      ) +
      "من " +
      W.formatDate(weeks[0]) +
      " لحد " +
      W.formatDate(weeks[5]) +
      ". الرسوم الصغيرة بتوضح اتجاه كل سعر لوحده، ومقاييسها مش موحّدة."
    );
  }

  function render(updateHistory) {
    if (!ready) return;

    if (updateHistory) {
      updateURL();
    }

    W.applyCity(
      config,
      city.value
    );

    const board = currentBoard();
    const rows = filteredRows(board);

    const updated = document.getElementById(
      "prices-updated"
    );

    updated.textContent = board
      ? W.formatDate(board.updatedAt)
      : "مفيش بيانات لسه";

    if (board) {
      updated.dateTime = board.updatedAt;
    } else {
      updated.removeAttribute("datetime");
    }

    W.show(
      "prices-sample-notice",
      Boolean(
        board && board.sample === true
      )
    );

    W.setText(
      "average-sale",
      W.formatNumber(
        average(rows, "salePerM2")
      )
    );

    W.setText(
      "average-rent",
      W.formatNumber(
        average(rows, "monthlyRent")
      )
    );

    W.setText(
      "price-row-count",
      W.formatNumber(rows.length)
    );

    W.setText(
      "price-results-status",
      "عدد نتائج الأسعار: " +
        W.formatNumber(rows.length)
    );

    /*
     * Both representations are generated from the same data.
     * CSS displays only the correct representation for the
     * current viewport and selects the table for printing.
     */

    renderTable(rows, board);
    renderCards(rows, board);
    renderChart(rows);
    renderHistoryRange(board, rows);

    W.show(
      "price-table-wrapper",
      rows.length > 0
    );

    W.show(
      "price-mobile-cards",
      rows.length > 0
    );

    W.show(
      "prices-empty",
      rows.length === 0
    );

    document.title =
      "أسعار عقارات " +
      W.getCity(config, city.value).name +
      " | " + config.siteName;
  }

  async function init() {
    ready = false;

    W.show("prices-loading", true);
    W.show("prices-content", false);
    W.show("prices-error", false);

    try {
      config = await W.getConfig();

      priceData = await W.loadJSON(
        "/data/prices.json"
      );

      if (
        !priceData ||
        !Array.isArray(priceData.boards)
      ) {
        throw new Error("Invalid price board");
      }

      W.fillSelect(
        city,
        config.cities,
        null
      );

      W.show(
        "price-city-field",
        config.cities.length > 1
      );

      readURL();

      ready = true;

      render(false);

      W.show("prices-loading", false);
      W.show("prices-content", true);

    } catch (error) {
      ready = false;

      console.error(
        "Wadeh price board:",
        error
      );

      W.show("prices-loading", false);
      W.show("prices-error", true);
    }
  }

  document.getElementById("price-filters")
    .addEventListener("submit", function (event) {
      event.preventDefault();

      render(true);
    });

  city.addEventListener("change", function () {
    if (!ready) return;

    fillDistricts();

    district.value = "";

    render(true);
  });

  [district, property].forEach(function (control) {
    control.addEventListener("change", function () {
      render(true);
    });
  });

  metric.addEventListener("change", function () {
    if (!ready) return;

    updateURL();

    renderChart(
      filteredRows(currentBoard())
    );
  });

  document.getElementById("print-prices")
    .addEventListener("click", function () {
      window.print();
    });

  document.getElementById("prices-retry")
    .addEventListener("click", init);

  window.addEventListener("popstate", function () {
    if (!ready) return;

    readURL();

    render(false);
  });

  init();
})();
