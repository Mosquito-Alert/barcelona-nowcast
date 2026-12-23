/* Shared by the portal's pages: the language and its formats, loading the data, the header and the footer,
   the colour scales and the daily-series chart. Needs d3 and Plot (assets/vendor) and the words (i18n.js). */
(function () {
  "use strict";
  const STR = window.PORTAL_STRINGS || { en: {} };
  // The region (assets/region.js) and its words (assets/i18n.region.js), which come before the shared ones. Without
  // the region's file the pages are Barcelona's.
  const R = window.PORTAL_REGION || {
    id: "barcelona", tz: "Europe/Madrid", data: "../barcelona-nowcast-data/", languages: Object.keys(STR),
    pages: ["index.html", "barris.html", "map.html", "about.html"], measures: ["catch", "presence"],
    season_measure: "catch", inputs: ["weather", "mosquito_alert_reports", "smart_traps", "sampling_effort", "bg"],
  };
  const RSTR = window.PORTAL_REGION_STRINGS || {};
  const LANGS = (R.languages || Object.keys(STR)).filter((l) => STR[l] || RSTR[l]);
  const LOCALES = { en: "en-GB", ca: "ca-ES", es: "es-ES", el: "el-GR" };
  const LANG_NAMES = { en: "English", ca: "Català", es: "Español", el: "Ελληνικά" };
  const P = (window.Portal = {});
  P.REGION = R;

  // ---- language: ?lang= in the address, then the reader's last choice, then the browser's, then English ----
  function chooseLang() {
    const q = new URLSearchParams(location.search).get("lang");
    if (q && LANGS.includes(q)) { try { localStorage.setItem("portal-lang", q); } catch (e) { /* private mode */ } return q; }
    let saved = null;
    try { saved = localStorage.getItem("portal-lang"); } catch (e) { /* private mode */ }
    if (saved && LANGS.includes(saved)) return saved;
    for (const l of navigator.languages || [navigator.language || "en"]) {
      const k = String(l).slice(0, 2).toLowerCase();
      if (LANGS.includes(k)) return k;
    }
    return LANGS.includes("en") ? "en" : LANGS[0];
  }
  P.lang = chooseLang();
  P.locale = LOCALES[P.lang] || "en-GB";
  // Catalan elides the article before the days 1 and 11 (l'1 de maig, de l'11 de juny, a l'1 d'abril): the words
  // write "el", "del" or "al" before every date, and the article is elided here once the date is in.
  const ELIDE = { el: "l’", del: "de l’", al: "a l’" };
  const elide = (s) =>
    s.replace(/\b(el|del|al|El|Del|Al) ((?:<[^>]+>)*)(1|11)(?= d)/g, (m, art, tags, n) => {
      const a = ELIDE[art.toLowerCase()];
      return (art[0] === art[0].toUpperCase() ? a[0].toUpperCase() + a.slice(1) : a) + tags + n;
    });
  // a word: the region's in the reader's language, the shared one, then the same in English, then the key itself
  const lookup = (key) => (RSTR[P.lang] && RSTR[P.lang][key]) ?? (STR[P.lang] && STR[P.lang][key]) ??
    (RSTR.en && RSTR.en[key]) ?? (STR.en && STR.en[key]);
  P.has = (key) => lookup(key) != null;
  P.t = function (key, vars) {
    let s = lookup(key) ?? key;
    if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (k in vars && vars[k] != null ? vars[k] : m));
    return P.lang === "ca" ? elide(s) : s;
  };
  const t = P.t;

  // ---- formats: every day is a date in the region (Barcelona), held as midnight UTC so that no time zone shifts it ----
  const dLong = new Intl.DateTimeFormat(P.locale, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const dShort = new Intl.DateTimeFormat(P.locale, { day: "numeric", month: "short", timeZone: "UTC" });
  const dMonth = new Intl.DateTimeFormat(P.locale, { month: "short", timeZone: "UTC" });
  P.day = (s) => (s instanceof Date ? s : s ? new Date(String(s).slice(0, 10) + "T00:00:00Z") : null);
  P.iso = (d) => d.toISOString().slice(0, 10);
  // today in the region, as a day held like the others (YYYY-MM-DD)
  const bcnToday = new Intl.DateTimeFormat("en-CA", { timeZone: R.tz, year: "numeric", month: "2-digit", day: "2-digit" });
  P.isToday = (d) => !!d && P.iso(P.day(d)) === bcnToday.format(new Date());
  P.isYesterday = (d) => !!d && P.iso(new Date(+P.day(d) + 864e5)) === bcnToday.format(new Date());
  P.fmtDay = (d) => (d ? dLong.format(P.day(d)) : "");
  // a day as the tiles name it: "Today", "Yesterday", or its date
  P.dayWord = (d) => (P.isToday(d) ? t("day.today") : P.isYesterday(d) ? t("day.yesterday") : P.fmtDay(d));
  P.fmtDayShort = (d) => (d ? dShort.format(P.day(d)) : "");
  // the first day of a range ending on `last`: without its year when the year is the same (a range across years
  // names both)
  P.fmtDayFrom = (d, last) => (d && last && P.day(d).getUTCFullYear() !== P.day(last).getUTCFullYear() ? P.fmtDay(d) : P.fmtDayShort(d));
  const dWeek = new Intl.DateTimeFormat(P.locale, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  P.fmtDayWeek = (d) => (d ? dWeek.format(P.day(d)) : "");
  // the same without the month (a narrow chart's day labels)
  const dWeekDay = new Intl.DateTimeFormat(P.locale, { weekday: "short", day: "numeric", timeZone: "UTC" });
  P.fmtWeekdayDay = (d) => (d ? dWeekDay.format(P.day(d)) : "");
  // an instant as the time of day in the region (07:00)
  const hourFmt = new Intl.DateTimeFormat("en-GB", { timeZone: R.tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  P.fmtHour = (d) => hourFmt.format(d);
  P.fmtMonth = (d) => dMonth.format(d);
  P.fmtNum = (x, digits) =>
    new Intl.NumberFormat(P.locale, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(x);
  // Expected catch: two decimals from 1 up, two significant digits below (0.14, 0.037), one decimal from 10.
  P.fmtCatch = (x) => {
    if (x == null || isNaN(x)) return "–";
    if (x >= 10) return P.fmtNum(x, 1);
    if (x >= 1) return P.fmtNum(x, 2);
    if (x === 0) return P.fmtNum(0, 0);
    const digits = Math.min(4, Math.max(2, 1 - Math.floor(Math.log10(x))));
    return P.fmtNum(x, digits);
  };
  P.fmtPct = (x, digits = 1) =>
    x == null || isNaN(x) ? "–" : new Intl.NumberFormat(P.locale, { style: "percent", minimumFractionDigits: digits,
                                                                    maximumFractionDigits: digits }).format(x);
  P.fmtValue = (measure) => (measure === "presence" ? (x) => P.fmtPct(x) : P.fmtCatch);
  // The top of a colour scale, as round as it is: 40%, 8.5.
  P.fmtTop = (measure, x) => (measure === "presence" ? P.fmtPct(x, 0) : P.fmtNum(x, Number.isInteger(x) ? 0 : 1));

  // ---- data: the CSV files keep codes as text, days as dates, TRUE/FALSE as booleans, the rest as numbers ----
  const TEXT_COLS = new Set(["barri", "grid_ID", "district", "run", "started", "outcome", "note", "basis", "name", "muni", "cell"]);
  function parseRow(r) {
    const o = {};
    for (const k in r) {
      const v = r[k];
      if (TEXT_COLS.has(k)) o[k] = v;
      else if (v === "" || v === "NA") o[k] = null;
      else if (/^\d{4}-\d{2}-\d{2}$/.test(v)) o[k] = P.day(v);
      else if (v === "TRUE" || v === "FALSE") o[k] = v === "TRUE";
      else if (!isNaN(+v)) o[k] = +v;
      else o[k] = v;
    }
    return o;
  }
  // The data are published in a repository of their own, served beside the site
  // (labs.mosquitoalert.com/barcelona-nowcast-data/; a region's in its own); paths below are relative to it.
  P.DATA = R.data;
  P.dataUrl = (path) => P.DATA + path;
  P.csv = (path) => d3.csv(P.dataUrl(path), { cache: "no-cache" }, parseRow);
  P.json = (path) =>
    fetch(P.dataUrl(path), { cache: "no-cache" }).then((r) => {
      if (!r.ok) throw new Error(path + ": " + r.status);
      return r.json();
    });

  // ---- the address keeps the reader's choices (#barri=01&day=2026-12-06&measure=catch) ----
  P.getState = () => Object.fromEntries(new URLSearchParams(location.hash.slice(1)));
  P.setState = (o) => {
    const s = new URLSearchParams(P.getState());
    for (const k in o) (o[k] == null ? s.delete(k) : s.set(k, o[k]));
    history.replaceState(null, "", "#" + s.toString());
  };

  // ---- page frame ----
  // The pages by spatial scale (John, 18 December 2026: the seasonal outlook is in the city page's forecast, no longer a
  // page of its own; outlook.html sends the reader there), those of the region only. The municipalities, the 100 m map
  // and the Mosquito Alert reports are pages of other regions (regions/pages; John, 19 December 2026).
  const PAGES = [["index.html", "nav.city"], ["barris.html", "nav.barris"], ["municipalities.html", "nav.municipalities"],
                 ["map.html", "nav.map"], ["map100.html", "nav.map100"], ["reports.html", "nav.reports"], ["about.html", "nav.about"]]
    .filter(([href]) => R.pages.includes(href));
  P.frame = function (page, titleKey) {
    document.documentElement.lang = P.lang;
    const head = document.createElement("header");
    head.className = "site-header";
    const nav = PAGES.map(([href, key]) =>
      `<a href="${href}"${href === page ? ' aria-current="page"' : ""}>${t(key)}</a>`).join("");
    // The languages as links (EN CA ES), each in its own language; a click keeps the page and its choices.
    const langs = LANGS;
    const picker = langs.length > 1
      ? `<nav class="lang-switch" aria-label="${t("lang.label")}">` +
        langs.map((l) => `<a href="?lang=${l}" data-lang="${l}" lang="${l}" hreflang="${l}" title="${LANG_NAMES[l] || l}"` +
                         ` aria-label="${LANG_NAMES[l] || l}"${l === P.lang ? ' aria-current="true"' : ""}>${l.toUpperCase()}</a>`).join("") +
        "</nav>"
      : "";
    head.innerHTML = `<div class="inner"><a class="site-name" href="index.html">${t("site.name")}</a>` +
      `<nav class="site-nav" aria-label="${t("site.name")}">${nav}</nav>${picker}</div>`;
    document.body.prepend(head);
    // While the site is a preview ("preview_html" in i18n.js not empty), a line above the header says so.
    const preview = t("preview_html");
    if (preview && preview !== "preview_html") {
      const bar = document.createElement("div");
      bar.className = "preview-bar";
      bar.innerHTML = `<div class="inner">${preview}</div>`;
      document.body.prepend(bar);
    }
    head.querySelectorAll(".lang-switch a").forEach((a) => a.addEventListener("click", (e) => {
      e.preventDefault();
      const l = a.dataset.lang;
      if (l === P.lang) return;
      try { localStorage.setItem("portal-lang", l); } catch (err) { /* private mode */ }
      const u = new URL(location.href);   // the address as it is now, with the reader's choices after the #
      u.searchParams.set("lang", l);
      location.href = u.toString();
    }));
    const foot = document.createElement("footer");
    foot.className = "site-footer";
    foot.innerHTML = `<div class="inner">${t("footer_html")}</div>` +
      // The funders' statement with their logos (John, 19 December 2026), where the region's settings ask for it: the
      // ERC's logo as published, and the EU's "Funded by the European Union" emblem in its positive version (the
      // Commission's file, EN_FundedbytheEU_RGB_POS), its flag over 1 cm high as the EU's rules ask. The statement names
      // H-MIP, linked to its website in the page's language, as E4Warning is named (John, 23 December 2026).
      (R.funding_footer
        ? `<div class="inner funding"><div class="funding-logos">` +
          `<img src="assets/img/erc-funded-by-eu.png" width="186" height="80" alt="${t("footer.funding.erc_alt")}">` +
          `<img src="assets/img/funded-by-eu.png" width="224" height="50" alt="${t("footer.funding.eu_alt")}">` +
          `</div><p>${t("footer.funding_html")}</p></div>`
        : "");
    document.body.append(foot);
    // a word the region sets to "" hides its element (a paragraph that does not apply there)
    document.querySelectorAll("[data-i18n]").forEach((el) => { el.textContent = t(el.dataset.i18n); el.hidden ||= el.textContent === ""; });
    document.querySelectorAll("[data-i18n-html]").forEach((el) => { el.innerHTML = t(el.dataset.i18nHtml); el.hidden ||= el.innerHTML === ""; });
    document.title = (titleKey ? t(titleKey).replace(/\{\w+\}/g, "").replace(/[,:]\s*$/, "").trim() + " · " : "") + t("site.name");
  };
  P.fail = function (err) {
    console.error(err);
    const main = document.querySelector("main");
    const p = document.createElement("p");
    p.className = "error";
    p.textContent = t("load.error", { detail: err && err.message ? err.message : String(err) });
    main.prepend(p);
  };
  // The newest day of the issue (its last provisional day, else its last day), named as today or yesterday when it is
  // one of them, and the day the provisional days start.
  P.status = function (el, latest) {
    const prov = latest.provisional, newest = prov ? prov.last_day : latest.last_day;
    const near = P.isToday(newest) ? "status.upto.today" : P.isYesterday(newest) ? "status.upto.yesterday" : null;
    const upto = t(near || "status.upto.date", { date: P.fmtDay(newest) });
    el.innerHTML = t(near ? "status_html" : "status.older_html", { upto, issue: P.fmtDay(latest.issue_date) }) +
      (prov ? " " + t("status.provisional_html", { first: P.fmtDay(prov.first_day) }) : "");
  };
  // Redraw on a change of width (not of height, which phones change while scrolling).
  P.onResize = function (fn) {
    let w = window.innerWidth, timer = null;
    window.addEventListener("resize", () => {
      if (window.innerWidth === w) return;
      w = window.innerWidth;
      clearTimeout(timer);
      timer = setTimeout(fn, 150);
    });
  };

  // ---- the background map: the ICGC's grey standard map (CC BY 4.0), faded so that the data's colours stay clear; ----
  // ---- outside Catalonia (the region's basemap "osm"), OpenStreetMap's standard map in grey, faded likewise ----
  // opts.minZoom: how far out the reader may zoom (a province needs more than a city).
  P.baseMap = function (id, opts = {}) {
    const map = L.map(id, { scrollWheelZoom: false, zoomSnap: 0.25, zoomControl: false });
    L.control.zoom({ zoomInTitle: t("map.zoom_in"), zoomOutTitle: t("map.zoom_out") }).addTo(map);
    map.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
    if (R.basemap === "osm")
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 18, minZoom: opts.minZoom ?? 6, opacity: 0.5, className: "basemap-grey",
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(map);
    else
      L.tileLayer("https://geoserveis.icgc.cat/servei/catalunya/mapa-base/wmts/estandard-gris/MON3857NW/{z}/{x}/{y}.png", {
        maxZoom: 18, minZoom: opts.minZoom ?? 10, opacity: 0.5, attribution: t("map.attribution_html"),
      }).addTo(map);
    return map;
  };

  // ---- colour: one hue per measure, light to dark; the darkest step takes every value above the top ----
  P.INK = "#191919";
  P.INK2 = "#666666";
  P.COLOR = { catch: "#257de0", presence: "#f47230" };
  P.COLOR.smart_trap_catch = P.COLOR.catch;                   // a smart trap's catch: a catch
  P.RAMP = {
    catch: ["#cce3fd", "#84b9f3", "#338ced", "#1b64be", "#0e3d7e"],
    presence: ["#fde3d3", "#f9b48d", "#f47230", "#c4511a", "#8a3510"],
  };
  P.RAMP.smart_trap_catch = P.RAMP.catch;
  // A round top for the colour scale, a little above the 99th percentile of the values shown.
  P.niceTop = function (values) {
    const v = values.filter((x) => x != null && !isNaN(x)).sort(d3.ascending);
    const q = d3.quantileSorted(v, 0.99) || d3.max(v) || 1;
    const p = Math.pow(10, Math.floor(Math.log10(q)));
    return (Math.ceil((q / p) * 2) / 2) * p;
  };
  P.rampDomain = (top) => d3.range(5).map((i) => (top * i) / 4);
  P.colorFn = function (measure, top) {
    const s = d3.scaleLinear().domain(P.rampDomain(top)).range(P.RAMP[measure]).interpolate(d3.interpolateRgb).clamp(true);
    return (v) => (v == null || isNaN(v) ? "#dddddd" : s(v));
  };
  P.plotColor = (measure, top, label) => ({
    type: "linear", domain: P.rampDomain(top), range: P.RAMP[measure], interpolate: "rgb", clamp: true, label,
    tickFormat: measure === "presence" ? (x) => P.fmtPct(x, 0) : (x) => P.fmtNum(x, x >= 10 || Number.isInteger(x) ? 0 : 1),
  });
  P.legend = (measure, top, label, width = 260) =>
    Plot.legend({ color: P.plotColor(measure, top, label), width, ticks: 5, style: { fontFamily: "inherit", fontSize: "11px" } });

  // ---- the daily series: line, 90% band, season marks, the city for comparison, a pointer with its tip ----
  // o: rows [{date, mean, lo, hi}], measure ("catch" | "presence"), season {start, end, threshold} or null,
  //    ref [{date, mean}] or null (drawn in grey), day (a date to mark) or null, tip (row => text), height,
  //    prov and refProv: the provisional days of the series and of the reference, drawn dashed after the last
  //    day of each, with a lighter band; their tips say they are provisional.
  //    xDomain [from, to] (Dates) and yMax: fixed axes, so that charts drawn one above the other can be compared
  //    (the city page's seasons); by default the axes follow the data.
  P.seriesChart = function (el, o) {
    const width = Math.max(300, Math.floor(el.clientWidth || 640));
    const color = P.COLOR[o.measure];
    const rows = o.rows;
    const prov = (o.prov || []).map((r) => ({ ...r, prov: true }));
    // the dashed stretch starts at the last day of the series, so that it joins the solid line
    const joined = prov.length && rows.length ? [rows[rows.length - 1], ...prov] : prov;
    const all = rows.concat(prov);
    const span = o.xDomain ? (o.xDomain[1] - o.xDomain[0]) / 864e5 : all.length ? (all[all.length - 1].date - all[0].date) / 864e5 : 0;
    const marks = [Plot.ruleY([0], { stroke: "#cccccc" })];
    if (o.season && o.season.threshold != null)
      marks.push(Plot.ruleY([o.season.threshold], { stroke: P.INK2, strokeWidth: 1, strokeDasharray: "4,3" }));
    marks.push(Plot.areaY(rows, { x: "date", y1: "lo", y2: "hi", fill: color, fillOpacity: 0.2 }));
    if (joined.length) marks.push(Plot.areaY(joined, { x: "date", y1: "lo", y2: "hi", fill: color, fillOpacity: 0.1 }));
    if (o.ref) marks.push(Plot.lineY(o.ref, { x: "date", y: "mean", stroke: "#8c8c8c", strokeWidth: 1.25 }));
    if (o.ref && o.ref.length && o.refProv && o.refProv.length)
      marks.push(Plot.lineY([o.ref[o.ref.length - 1], ...o.refProv],
                            { x: "date", y: "mean", stroke: "#8c8c8c", strokeWidth: 1.25, strokeDasharray: "4,3" }));
    marks.push(Plot.lineY(rows, { x: "date", y: "mean", stroke: color, strokeWidth: 2 }));
    if (joined.length) marks.push(Plot.lineY(joined, { x: "date", y: "mean", stroke: color, strokeWidth: 2, strokeDasharray: "5,4" }));
    if (o.season) {
      const lines = [];
      if (o.season.start) lines.push({ x: o.season.start, text: t("chart.start", { date: P.fmtDayShort(o.season.start) }), a: "start", dx: 4 });
      if (o.season.end) lines.push({ x: o.season.end, text: t("chart.end", { date: P.fmtDayShort(o.season.end) }), a: "end", dx: -4 });
      if (lines.length) {
        marks.push(Plot.ruleX(lines, { x: "x", stroke: P.INK2, strokeWidth: 1 }));
        for (const l of lines)
          marks.push(Plot.text([l], { x: "x", text: "text", frameAnchor: "top", textAnchor: l.a, dx: l.dx, dy: -12,
                                      fill: P.INK2, fontSize: 11 }));
      }
    }
    if (o.day) marks.push(Plot.ruleX([o.day], { stroke: P.INK, strokeWidth: 1, strokeDasharray: "2,2" }));
    const tip = (d) => o.tip(d) + (d.prov ? "\n" + t("tip.provisional") : "");
    marks.push(
      Plot.ruleX(all, Plot.pointerX({ x: "date", stroke: P.INK2, strokeOpacity: 0.4 })),
      Plot.dot(all, Plot.pointerX({ x: "date", y: "mean", r: 4, fill: color, stroke: "white", strokeWidth: 1.5 })),
      Plot.tip(all, Plot.pointerX({ x: "date", y: "mean", title: tip, fontSize: 12, lineHeight: 1.3 }))
    );
    const monthly = span > 75;
    const chart = Plot.plot({
      width, height: o.height || 250, marginLeft: 46, marginRight: 14, marginTop: 24, marginBottom: 28,
      style: { fontFamily: "inherit", fontSize: "12px", color: P.INK2, overflow: "visible" },
      x: { type: "utc", label: null, ...(o.xDomain ? { domain: o.xDomain } : {}),
           ...(monthly ? { ticks: d3.utcMonth.every(width < 560 ? 2 : 1), tickFormat: P.fmtMonth }
                                                  : { ticks: 6, tickFormat: P.fmtDayShort }) },
      y: { label: null, grid: true, nice: true, zero: true, ...(o.yMax > 0 ? { domain: [0, o.yMax] } : {}),
           tickFormat: o.measure === "presence" ? (x) => P.fmtPct(x, 0) : (x) => P.fmtNum(x, Number.isInteger(x) ? 0 : 1) },
      marks,
    });
    el.replaceChildren(chart);
    return chart;
  };
  // ---- the hourly forecast: line and 90% band over the hours of its days, night shaded, the days named at their ----
  // ---- midnights, the time now marked, a pointer with its tip ----
  // o: rows [{time (Date: the start of the hour), date, hour (local), mean, lo, hi}] in time order, nights [{from, to}]
  //    (Dates), days [{at (Date: the first hour of the day), label}], now (Date) or null, tip (row => text), height,
  //    tickHours (the local hours with a tick; default 0, 6, 12 and 18), yMax (a fixed top of the axis, so that two
  //    charts drawn one above the other can be compared; by default the axis follows the data).
  P.hourlyChart = function (el, o) {
    const width = Math.max(300, Math.floor(el.clientWidth || 640));
    const color = P.COLOR.catch;
    // each hour is drawn at its middle
    const pts = o.rows.map((r) => ({ ...r, x: new Date(+r.time + 18e5) }));
    const x0 = o.rows[0].time, x1 = new Date(+o.rows[o.rows.length - 1].time + 36e5);
    const tickHours = o.tickHours || [0, 6, 12, 18];
    const ticks = o.rows.filter((r) => tickHours.includes(r.hour)).map((r) => r.time);
    const marks = [
      Plot.rect(o.nights, { x1: "from", x2: "to", fill: "#efefef" }),
      Plot.ruleY([0], { stroke: "#cccccc" }),
      Plot.ruleX(o.days, { x: "at", stroke: "#b5b5b5", strokeWidth: 1 }),
      Plot.text(o.days, { x: "at", text: "label", frameAnchor: "top", textAnchor: "start", dx: 4, dy: -12, fill: P.INK2,
                          fontSize: 11 }),
      Plot.areaY(pts, { x: "x", y1: "lo", y2: "hi", fill: color, fillOpacity: 0.2, curve: "monotone-x" }),
      Plot.lineY(pts, { x: "x", y: "mean", stroke: color, strokeWidth: 2, curve: "monotone-x" }),
    ];
    if (o.now && o.now >= x0 && o.now <= x1)
      marks.push(Plot.ruleX([o.now], { stroke: P.INK, strokeWidth: 1, strokeDasharray: "2,2" }),
                 Plot.text([o.now], { x: (d) => d, text: () => t("hourly.now"), frameAnchor: "bottom", textAnchor: "start",
                                      dx: 3, dy: -4, fill: P.INK, fontSize: 11 }));
    marks.push(
      Plot.ruleX(pts, Plot.pointerX({ x: "x", stroke: P.INK2, strokeOpacity: 0.4 })),
      Plot.dot(pts, Plot.pointerX({ x: "x", y: "mean", r: 4, fill: color, stroke: "white", strokeWidth: 1.5 })),
      Plot.tip(pts, Plot.pointerX({ x: "x", y: "mean", title: o.tip, fontSize: 12, lineHeight: 1.3 }))
    );
    const chart = Plot.plot({
      width, height: o.height || 220, marginLeft: 52, marginRight: 14, marginTop: 24, marginBottom: 28,
      style: { fontFamily: "inherit", fontSize: "12px", color: P.INK2, overflow: "visible" },
      // on a phone, the hour alone (06, 12), or the labels run together
      x: { type: "utc", label: null, domain: [x0, x1], ticks, tickFormat: width < 560 ? (d) => P.fmtHour(d).slice(0, 2) : P.fmtHour },
      y: { label: null, grid: true, nice: true, zero: true, ...(o.yMax > 0 ? { domain: [0, o.yMax] } : {}), tickFormat: P.fmtCatch },
      marks,
    });
    el.replaceChildren(chart);
    return chart;
  };
  P.tipText = (measure, d, extra) =>
    t(P.has("tip." + measure) ? "tip." + measure : measure === "presence" ? "tip.presence" : "tip.catch", {
      date: P.fmtDay(d.date), value: P.fmtValue(measure)(d.mean), lo: P.fmtValue(measure)(d.lo), hi: P.fmtValue(measure)(d.hi),
    }) + (extra ? "\n" + extra : "");
  P.pick = (rows, measure) =>
    rows.map((r) => ({ date: r.date, mean: r[measure + "_mean"], lo: r[measure + "_q05"], hi: r[measure + "_q95"], row: r }));
})();
