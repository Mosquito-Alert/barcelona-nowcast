/* The outlook page: the newest seasonal outlook, citywide, beside the typical year and last season, and the
   season's start in each. Every curve is a mean over the 7 days ending on the day plotted, as the outlook's
   weekly windows are (as the outlook's figure, scripts/ops/outlook_figure.R, draws them). */
(function () {
  "use strict";
  const P = window.Portal, t = P.t;
  P.frame("outlook.html", "outlook.title");
  const BLUE = P.COLOR.catch, ORANGE = P.COLOR.presence, GREY = "#8c8c8c";
  const DAY = 864e5;
  const fmtMonthYear = new Intl.DateTimeFormat(P.locale, { month: "long", year: "numeric", timeZone: "UTC" });

  // Means over the 7 days ending on each day of a daily series [{date, catch}] (over the days there are, at its start).
  function roll7(rows) {
    const byDay = new Map(rows.map((r) => [+r.date, r.catch]));
    return rows.map((r) => {
      let s = 0, n = 0;
      for (let k = 0; k < 7; k++) {
        const v = byDay.get(+r.date - k * DAY);
        if (v != null && !isNaN(v)) { s += v; n++; }
      }
      return { date: r.date, catch: n ? s / n : null };
    });
  }
  // A day moved to the same day of another year (29 February is dropped in a common year).
  function onYear(d, year) {
    const x = new Date(Date.UTC(year, d.getUTCMonth(), d.getUTCDate()));
    return x.getUTCMonth() === d.getUTCMonth() ? x : null;
  }

  Promise.all([P.json("data/outlook.json").catch(() => null), P.csv("data/outlook_citywide.csv").catch(() => []),
               P.csv("data/outlook_typical_year.csv").catch(() => []), P.csv("data/series_citywide.csv").catch(() => [])])
    .then(([info, rows, typical, series]) => {
      const status = document.getElementById("status");
      if (!info || !rows.length) { status.textContent = t("outlook.none"); return; }
      document.getElementById("outlook").hidden = false;
      status.innerHTML = t("outlook.status_html", { issued: P.fmtDay(info.issued),
                                                    init: fmtMonthYear.format(P.day(info.seas5.start)) });
      const year = info.season_year;
      const from = new Date(Date.UTC(year, 0, 1));
      const asof = P.day(info.models_as_of);
      // the outlook's weeks from 1 January of the season it is about
      const win = rows.filter((r) => r.date >= from);
      if (!win.length) { status.textContent = t("outlook.none"); return; }
      const to = win[win.length - 1].date;
      const inRange = (r) => r.catch != null && r.date >= from && r.date <= to;
      const typ = typical.filter(inRange);
      // last season, as first published, on this season's calendar; this season so far, to the models' as-of date
      const lastDaily = series.filter((r) => r.date.getUTCFullYear() === year - 1)
        .map((r) => ({ date: onYear(r.date, year), catch: r.catch_mean })).filter((r) => r.date);
      const last = roll7(lastDaily).filter(inRange);
      const soFar = roll7(series.filter((r) => r.date.getUTCFullYear() === year && r.date <= asof)
        .map((r) => ({ date: r.date, catch: r.catch_mean }))).filter(inRange);

      tiles(info);
      document.getElementById("chart-title").textContent = t("outlook.chart.title", { to: fmtMonthYear.format(to) });
      const cont = win.some((r) => !(r.days_seas5 > 0));
      legend(info, cont, typ.length > 0, last.length > 0, soFar.length > 0);
      files(info, typ.length > 0);
      const draw = () => chart(info, win, typ, last, soFar, from, to);
      draw();
      P.onResize(draw);
    })
    .catch(P.fail);

  function tiles(info) {
    const s = info.season;
    if (!s) return;
    const tile = (label, value, detail, color) =>
      `<div class="tile"><div class="label">${label}</div><div class="value">` +
      (color ? `<span class="swatch" style="background:${color}"></span>` : "") + `${value}</div>` +
      `<div class="detail">${detail}</div></div>`;
    const html = [];
    if (s.start)
      html.push(tile(t("outlook.tile.start.label", { year: info.season_year }),
                     t(s.started ? "outlook.tile.began" : "outlook.tile.start", { date: P.fmtDayShort(s.start) }),
                     s.started || !s.start_q05 ? "" :
                       t("outlook.tile.start.detail", { lo: P.fmtDayShort(s.start_q05), hi: P.fmtDayShort(s.start_q95) }),
                     BLUE));
    if (s.typical_start)
      html.push(tile(t("outlook.tile.typical.label"), P.fmtDayShort(s.typical_start),
                     info.typical_year && info.typical_year.years ? t("outlook.tile.typical.detail", { years: info.typical_year.years }) : "",
                     GREY));
    if (s.last_year_start)
      html.push(tile(t("outlook.tile.last.label", { year: s.last_year }), P.fmtDayShort(s.last_year_start),
                     t("outlook.tile.last.detail"), ORANGE));
    document.getElementById("tiles").innerHTML = html.join("");
  }

  function legend(info, hasCont, hasTyp, hasLast, hasSoFar) {
    const line = (color, style, w) => `<span class="line" style="border-top:${w || 2}px ${style} ${color}"></span>`;
    const keys = [[line(BLUE, "solid"), t("outlook.key.outlook")]];
    if (hasCont) keys.push([line(BLUE, "dotted"), t("outlook.key.continuation")]);
    keys.push([`<span class="band" style="background:${BLUE};opacity:0.3"></span>`, t("outlook.key.weather", { n: info.seas5.members })]);
    keys.push([line(BLUE, "dashed", 1), t("outlook.key.models")]);
    if (hasTyp) keys.push([line(GREY, "dashed"), info.typical_year && info.typical_year.years
      ? t("outlook.key.typical", { years: info.typical_year.years }) : t("outlook.key.typical_plain")]);
    if (hasLast) keys.push([line(ORANGE, "solid"), t("outlook.key.last", { year: info.season_year - 1 })]);
    if (hasSoFar) keys.push([line(P.INK, "solid"), t("outlook.key.so_far", { year: info.season_year })]);
    document.getElementById("legend").innerHTML = keys.map(([k, l]) => `<span class="key">${k}${l}</span>`).join("");
  }

  function files(info, hasTyp) {
    const a = (path, label) => `<a href="${P.dataUrl(path)}">${label || path.replace(/^data\//, "")}</a>`;
    const list = [a("data/outlook_citywide.csv")].concat(hasTyp ? [a("data/outlook_typical_year.csv")] : []);
    const extra = info.figure ? " " + t("outlook.read.figure_html", { figure: a(info.figure, t("outlook.read.figure_link")) }) : "";
    document.getElementById("files").innerHTML =
      t("outlook.read.files_html", { files: list.join(", "), record: a(info.folder + "outlook_record.json", info.folder) }) + extra;
  }

  function chart(info, win, typ, last, soFar, from, to) {
    const el = document.getElementById("chart");
    const width = Math.max(300, Math.floor(el.clientWidth || 640));
    const fc = win.filter((r) => r.days_seas5 > 0);
    const cont = win.filter((r) => !(r.days_seas5 > 0));
    // the dotted stretch after the forecast's end starts at its last week, so the line is unbroken
    const contJoined = cont.length && fc.length ? [fc[fc.length - 1], ...cont] : cont;
    const ymax = d3.max([...win.map((r) => Math.max(r.catch_q95 || 0, r.catch_w95 || 0, r.catch_mean || 0)),
                         ...typ.map((r) => r.catch), ...last.map((r) => r.catch), ...soFar.map((r) => r.catch)]) || 1;
    const marks = [];
    const s = info.season;
    // the season's start in the outlook, with the range of the weather scenarios behind it
    if (s && s.start && !s.started && s.start_q05 && s.start_q95)
      marks.push(Plot.rect([{ x1: P.day(s.start_q05), x2: P.day(s.start_q95) }], { x1: "x1", x2: "x2", fill: BLUE, fillOpacity: 0.07 }));
    marks.push(Plot.ruleY([0], { stroke: "#cccccc" }));
    if (fc.length) marks.push(Plot.areaY(fc, { x: "date", y1: "catch_w05", y2: "catch_w95", fill: BLUE, fillOpacity: 0.22 }));
    for (const k of ["catch_q05", "catch_q95"])
      marks.push(Plot.lineY(win, { x: "date", y: k, stroke: BLUE, strokeWidth: 0.8, strokeDasharray: "5,3", strokeOpacity: 0.8 }));
    if (typ.length) marks.push(Plot.lineY(typ, { x: "date", y: "catch", stroke: GREY, strokeWidth: 1.5, strokeDasharray: "6,4" }));
    if (last.length) marks.push(Plot.lineY(last, { x: "date", y: "catch", stroke: ORANGE, strokeWidth: 1.5 }));
    if (soFar.length) marks.push(Plot.lineY(soFar, { x: "date", y: "catch", stroke: P.INK, strokeWidth: 2 }));
    if (fc.length) marks.push(Plot.lineY(fc, { x: "date", y: "catch_mean", stroke: BLUE, strokeWidth: 2 }));
    if (contJoined.length)
      marks.push(Plot.lineY(contJoined, { x: "date", y: "catch_mean", stroke: BLUE, strokeWidth: 2, strokeDasharray: "1.5,3.5",
                                          strokeLinecap: "round" }));
    marks.push(Plot.dot(win, { x: "date", y: "catch_mean", r: 2.5, fill: BLUE }));
    if (s && s.start) {
      const d = P.day(s.start);
      if (d >= from && d <= to) {
        marks.push(Plot.ruleX([d], { stroke: P.INK2, strokeWidth: 1 }));
        marks.push(Plot.text([{ x: d, text: t(s.started ? "chart.start" : "outlook.chart.start", { date: P.fmtDayShort(d) }) }],
                             { x: "x", text: "text", frameAnchor: "top", textAnchor: "start", dx: 4, dy: -12, fill: P.INK2, fontSize: 11 }));
      }
    }
    const typBy = new Map(typ.map((r) => [+r.date, r.catch]));
    const lastBy = new Map(last.map((r) => [+r.date, r.catch]));
    const f = P.fmtCatch;
    const tip = (r) => {
      const lines = [t("outlook.tip.week", { from: P.fmtDayShort(r.window_start), to: P.fmtDay(r.date) }),
                     t("outlook.tip.outlook", { value: f(r.catch_mean) })];
      lines.push(r.days_seas5 > 0 ? t("outlook.tip.weather", { lo: f(r.catch_w05), hi: f(r.catch_w95) }) : t("outlook.tip.continuation"));
      lines.push(t("outlook.tip.models", { lo: f(r.catch_q05), hi: f(r.catch_q95) }));
      if (typBy.has(+r.date)) lines.push(t("outlook.tip.typical", { value: f(typBy.get(+r.date)) }));
      if (lastBy.has(+r.date)) lines.push(t("outlook.tip.last", { year: info.season_year - 1, value: f(lastBy.get(+r.date)) }));
      return lines.join("\n");
    };
    marks.push(
      Plot.ruleX(win, Plot.pointerX({ x: "date", stroke: P.INK2, strokeOpacity: 0.4 })),
      Plot.dot(win, Plot.pointerX({ x: "date", y: "catch_mean", r: 4, fill: BLUE, stroke: "white", strokeWidth: 1.5 })),
      Plot.tip(win, Plot.pointerX({ x: "date", y: "catch_mean", title: tip, fontSize: 12, lineHeight: 1.3 }))
    );
    const plot = Plot.plot({
      width, height: 300, marginLeft: 46, marginRight: 14, marginTop: 24, marginBottom: 28,
      style: { fontFamily: "inherit", fontSize: "12px", color: P.INK2, overflow: "visible" },
      x: { type: "utc", label: null, domain: [from, to], ticks: d3.utcMonth.every(width < 560 ? 2 : 1), tickFormat: P.fmtMonth },
      y: { label: null, grid: true, nice: true, zero: true,
           tickFormat: (x) => P.fmtNum(x, ymax < 1 ? 2 : Number.isInteger(x) ? 0 : 1) },
      marks,
    });
    el.replaceChildren(plot);
  }
})();
