/* The neighbourhoods page: a map of the 73 neighbourhoods on a chosen day, one neighbourhood's series beside the
   city's, every neighbourhood by day, and the chosen day as a table. The choices are kept in the address. */
(function () {
  "use strict";
  const P = window.Portal, t = P.t;
  P.frame("barris.html", "barris.title");

  P.json("data/latest.json")
    .then((latest) => {
      P.status(document.getElementById("status"), latest);
      const years = latest.years;
      let year = +P.getState().year || years[years.length - 1];
      if (!years.includes(year)) year = years[years.length - 1];
      if (years.length > 1) {
        const sel = document.getElementById("year");
        sel.innerHTML = years.map((y) => `<option value="${y}"${y === year ? " selected" : ""}>${y}</option>`).join("");
        sel.addEventListener("change", () => { P.setState({ year: sel.value, day: null }); location.reload(); });
        document.getElementById("year-control").hidden = false;
      }
      // The provisional days are optional: without their files the series end with the last day issued.
      const inYear = (r) => r.date.getUTCFullYear() === year;
      return Promise.all([P.csv(`data/series_barris_${year}.csv`), P.csv("data/series_citywide.csv"),
                          P.json("data/geo/barris.geojson"), P.csv("data/provisional_barris.csv").catch(() => []),
                          P.csv("data/provisional_citywide.csv").catch(() => [])])
        .then(([rows, city, geo, provRows, provCity]) =>
          init(year, rows, city.filter(inYear), geo, provRows.filter(inYear), provCity.filter(inYear)));
    })
    .catch(P.fail);

  function init(year, rows, city, geo, provRows, provCity) {
    const info = new Map(geo.features.map((f) => [f.properties.barri, f.properties]));
    const order = geo.features.map((f) => f.properties.barri);          // by district, then code
    const days = Array.from(new Set(rows.map((r) => +r.date))).sort(d3.ascending).map((x) => new Date(x));
    const key = (b, d) => b + "|" + +d;
    const cell = new Map(rows.map((r) => [key(r.barri, r.date), r]));
    const byBarri = d3.group(rows, (r) => r.barri);
    const cityByDay = new Map(city.concat(provCity).map((r) => [+r.date, r]));
    const provByBarri = d3.group(provRows, (r) => r.barri);
    const top = { catch: P.niceTop(rows.map((r) => r.catch_mean)), presence: P.niceTop(rows.map((r) => r.presence_mean)) };
    const nameOf = (b) => (info.get(b) || {}).name || b;
    const districtOf = (b) => (info.get(b) || {}).district_name || "";

    // ---- the reader's choices ----
    const st = P.getState();
    let measure = st.measure === "presence" ? "presence" : "catch";
    let di = days.length - 1;
    if (st.day) { const i = days.findIndex((d) => P.iso(d) === st.day); if (i >= 0) di = i; }
    let barri = info.has(st.barri) ? st.barri
      : d3.greatest(rows.filter((r) => +r.date === +days[days.length - 1]), (r) => r.catch_mean).barri;
    const remember = () => P.setState({ barri, day: P.iso(days[di]), measure });
    const val = (b, i) => { const r = cell.get(key(b, days[i])); return r ? r[measure + "_mean"] : null; };

    // ---- controls ----
    const slider = document.getElementById("day");
    slider.max = String(days.length - 1);
    slider.value = String(di);
    slider.addEventListener("input", () => { di = +slider.value; onDay(false); });
    slider.addEventListener("change", () => { di = +slider.value; onDay(true); });
    const buttons = document.querySelectorAll("#measure button");
    buttons.forEach((b) => b.addEventListener("click", () => { measure = b.dataset.m; onMeasure(); }));
    const select = document.getElementById("barri");
    const groups = d3.groups(order, districtOf);
    select.innerHTML = groups.map(([dname, bs]) =>
      `<optgroup label="${dname}">` + bs.map((b) => `<option value="${b}">${nameOf(b)}</option>`).join("") + "</optgroup>").join("");
    select.value = barri;
    select.addEventListener("change", () => choose(select.value));

    // ---- map ----
    const map = P.baseMap("map");
    let color = P.colorFn(measure, top[measure]);
    const style = (f) => {
      const on = f.properties.barri === barri;
      return { fillColor: color(val(f.properties.barri, di)), fillOpacity: 0.85, color: on ? P.INK : "#ffffff", weight: on ? 2.5 : 0.8 };
    };
    const tipHtml = (b) => {
      const r = cell.get(key(b, days[di]));
      if (!r) return nameOf(b);
      const f = P.fmtValue(measure);
      return `<strong>${nameOf(b)}</strong> (${districtOf(b)})<br>${t("m." + measure)}: ${f(r[measure + "_mean"])}<br>` +
        `${t("w.interval")}: ${t("w.range", { lo: f(r[measure + "_q05"]), hi: f(r[measure + "_q95"]) })}`;
    };
    const layer = L.geoJSON(geo, {
      style,
      onEachFeature: (f, l) => {
        l.bindTooltip(() => tipHtml(f.properties.barri), { sticky: true });
        l.on("click", () => choose(f.properties.barri));
        l.on("mouseover", () => l.setStyle({ weight: 2.5, color: P.INK }));
        l.on("mouseout", () => layer.resetStyle(l));
      },
    }).addTo(map);
    map.fitBounds(layer.getBounds(), { padding: [6, 6] });
    const legend = L.control({ position: "bottomright" });
    legend.onAdd = () => { const d = L.DomUtil.create("div", "map-legend"); return d; };
    legend.addTo(map);
    const drawLegend = () => legend.getContainer().replaceChildren(P.legend(measure, top[measure], t("m." + measure), 220));

    // ---- one neighbourhood beside the city ----
    function drawSeries() {
      const rs = byBarri.get(barri) || [];
      document.getElementById("series-title").textContent = t("barris.series.title", { name: nameOf(barri), year });
      document.getElementById("series-sub").textContent =
        t("barris.series.sub") + (provRows.length ? " " + t("chart.sub.provisional") : "");
      document.getElementById("series-legend").innerHTML =
        `<span class="key"><span class="line" style="border-color:${P.COLOR.catch}"></span>` +
        `<span class="line" style="border-color:${P.COLOR.presence}"></span>${nameOf(barri)}</span>` +
        `<span class="key"><span class="line" style="border-color:#8c8c8c"></span>${t("w.city")}</span>`;
      for (const m of ["catch", "presence"]) {
        const f = P.fmtValue(m);
        P.seriesChart(document.getElementById("chart-barri-" + m), {
          rows: P.pick(rs, m), prov: P.pick(provByBarri.get(barri) || [], m), measure: m,
          ref: P.pick(city, m), refProv: P.pick(provCity, m), day: days[di], height: 190,
          tip: (d) => P.tipText(m, d, `${t("w.city")}: ${f((cityByDay.get(+d.date) || {})[m + "_mean"])}`),
        });
      }
    }

    // ---- every neighbourhood by day ----
    function drawHeat() {
      const el = document.getElementById("heat");
      const width = Math.max(320, Math.floor(el.clientWidth || 900));
      const names = order.map(nameOf);
      const narrow = width < 640;
      document.getElementById("heat-title").textContent = t("barris.heat.title", { measure: t("m." + measure), year });
      document.getElementById("heat-sub").textContent = t("barris.heat.sub", { max: P.fmtTop(measure, top[measure]) });
      document.getElementById("heat-legend").replaceChildren(P.legend(measure, top[measure], t("m." + measure), 260));
      const next = (d) => d3.utcDay.offset(d.date, 1);
      const chart = Plot.plot({
        width, height: order.length * 10 + 36, marginLeft: narrow ? 110 : 170, marginRight: 8, marginTop: 6, marginBottom: 26,
        style: { fontFamily: "inherit", fontSize: "10px", color: P.INK2 },
        x: { type: "utc", label: null, ticks: d3.utcMonth.every(width < 700 ? 2 : 1), tickFormat: P.fmtMonth },
        y: { domain: names, label: null, tickSize: 0, tickFormat: (n) => (narrow && n.length > 18 ? n.slice(0, 17) + "…" : n) },
        color: P.plotColor(measure, top[measure], t("m." + measure)),
        marks: [
          Plot.barX(rows, { x1: "date", x2: next, y: (d) => nameOf(d.barri), fill: (d) => d[measure + "_mean"], inset: 0 }),
          Plot.ruleX([days[di]], { stroke: P.INK, strokeWidth: 1 }),
          Plot.tip(rows, Plot.pointer({
            x: (d) => d3.utcHour.offset(d.date, 12), y: (d) => nameOf(d.barri), fontSize: 12, lineHeight: 1.3,
            title: (d) => {
              const f = P.fmtValue(measure);
              return t("tip.barri", { name: nameOf(d.barri), district: districtOf(d.barri), date: P.fmtDay(d.date),
                                      measure: t("m." + measure), value: f(d[measure + "_mean"]),
                                      lo: f(d[measure + "_q05"]), hi: f(d[measure + "_q95"]) });
            },
          })),
        ],
      });
      chart.addEventListener("click", () => {
        const d = chart.value;
        if (!d) return;
        const i = days.findIndex((x) => +x === +d.date);
        if (i >= 0) { di = i; slider.value = String(i); }
        choose(d.barri);
        onDay(true);
      });
      el.replaceChildren(chart);
    }

    // ---- the chosen day, highest first ----
    function drawTable() {
      const f = P.fmtValue(measure);
      const rs = order.map((b) => cell.get(key(b, days[di]))).filter(Boolean)
        .sort((a, b) => d3.descending(a[measure + "_mean"], b[measure + "_mean"]));
      document.getElementById("table-title").textContent = t("barris.table.title", { date: P.fmtDay(days[di]) });
      const head = `<thead><tr><th class="num">${t("w.rank")}</th><th>${t("w.neighbourhood")}</th><th>${t("w.district")}</th>` +
        `<th class="num">${t("m." + measure)}</th><th class="num">${t("w.interval")}</th></tr></thead>`;
      const body = rs.map((r, i) =>
        `<tr data-b="${r.barri}"${r.barri === barri ? ' class="selected"' : ""}><td class="num">${i + 1}</td><td>${nameOf(r.barri)}</td>` +
        `<td>${districtOf(r.barri)}</td><td class="num">${f(r[measure + "_mean"])}</td>` +
        `<td class="num">${t("w.range", { lo: f(r[measure + "_q05"]), hi: f(r[measure + "_q95"]) })}</td></tr>`).join("");
      const table = document.getElementById("table");
      table.innerHTML = head + "<tbody>" + body + "</tbody>";
      table.querySelectorAll("tbody tr").forEach((tr) => tr.addEventListener("click", () => choose(tr.dataset.b)));
    }

    function titles() {
      document.getElementById("day-label").textContent = P.fmtDay(days[di]);
      document.getElementById("map-title").textContent = t("barris.map.title", { measure: t("m." + measure), date: P.fmtDay(days[di]) });
      buttons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.m === measure)));
    }
    function choose(b) {
      if (!info.has(b)) return;
      barri = b;
      select.value = b;
      layer.setStyle(style);
      drawSeries();
      drawTable();
      remember();
    }
    // While the slider moves: the map, the labels, the table and the marks on the series; the heatmap when it stops.
    function onDay(full) {
      titles();
      layer.setStyle(style);
      drawTable();
      drawSeries();
      if (full) { drawHeat(); remember(); }
    }
    function onMeasure() {
      color = P.colorFn(measure, top[measure]);
      titles();
      layer.setStyle(style);
      drawLegend();
      drawHeat();
      drawTable();
      remember();
    }
    titles();
    drawLegend();
    drawSeries();
    drawHeat();
    drawTable();
    P.onResize(() => { drawSeries(); drawHeat(); map.invalidateSize(); });
  }
})();
