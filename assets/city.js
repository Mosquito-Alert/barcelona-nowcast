/* The city page: the newest values, the season, and the year's two citywide series. */
(function () {
  "use strict";
  const P = window.Portal, t = P.t;
  P.frame("index.html", "city.title");

  // The provisional days are optional: without their file the charts end with the last day of the series.
  Promise.all([P.json("data/latest.json"), P.csv("data/series_citywide.csv"), P.csv("data/season.csv"),
               P.csv("data/provisional_citywide.csv").catch(() => [])])
    .then(([latest, city, season, provCity]) => {
      P.status(document.getElementById("status"), latest);
      const years = latest.years;
      let year = +P.getState().year || years[years.length - 1];
      if (!years.includes(year)) year = years[years.length - 1];
      if (years.length > 1) {
        const sel = document.getElementById("year");
        sel.innerHTML = years.map((y) => `<option value="${y}"${y === year ? " selected" : ""}>${y}</option>`).join("");
        sel.addEventListener("change", () => { year = +sel.value; P.setState({ year }); draw(); });
        document.getElementById("year-control").hidden = false;
      }
      // The season of a year: as the newest issue that saw that year gave it.
      const seasonOf = (y) => { const s = season.filter((r) => r.year === y); return s.length ? s[s.length - 1] : null; };

      // The tiles show the newest day of the issue: its last provisional day (today, when the run's weather reaches
      // the end of today), else the last day of the series.
      function tiles(rows, prov, s) {
        const last = prov.length ? prov[prov.length - 1] : rows[rows.length - 1];
        const detail = !prov.length ? "tile.detail" : P.isToday(last.date) ? "tile.detail.today" : "tile.detail.provisional";
        const tile = (label, value, detail, color) =>
          `<div class="tile"><div class="label">${label}</div><div class="value">` +
          (color ? `<span class="swatch" style="background:${color}"></span>` : "") + `${value}</div>` +
          `<div class="detail">${detail}</div></div>`;
        const html = [];
        for (const m of ["catch", "presence"]) {
          const f = P.fmtValue(m);
          html.push(tile(t(`tile.${m}.label`), f(last[m + "_mean"]),
                         t(detail, { date: P.fmtDay(last.date), lo: f(last[m + "_q05"]), hi: f(last[m + "_q95"]) }), P.COLOR[m]));
        }
        if (s) {
          const value = s.started && s.ended ? t("season.ran", { start: P.fmtDayShort(s.start), end: P.fmtDayShort(s.end) })
            : s.started ? t("season.since", { start: P.fmtDayShort(s.start) }) : t("season.not_started");
          const lines = [];
          if (s.started && s.peak != null) lines.push(t("season.peak", { peak: P.fmtCatch(s.peak), date: P.fmtDay(s.peak_date) }));
          if (!s.started && s.start_expected) lines.push(t("season.expected_start", { date: P.fmtDay(s.start_expected) }));
          if (s.started && !s.ended && s.end_expected) lines.push(t("season.expected_end", { date: P.fmtDay(s.end_expected) }));
          if (s.provisional) lines.push(t("season.provisional"));
          html.push(tile(t("tile.season.label", { year: s.year }), value, lines.join(" ")));
        }
        document.getElementById("tiles").innerHTML = html.join("");
      }

      function draw() {
        const rows = city.filter((r) => r.date.getUTCFullYear() === year);
        if (!rows.length) return;
        const prov = provCity.filter((r) => r.date.getUTCFullYear() === year);
        const s = seasonOf(year);
        tiles(rows, prov, s);
        const marks = s ? { start: s.started ? s.start : null, end: s.ended ? s.end : null } : null;
        const provSub = prov.length ? " " + t("chart.sub.provisional") : "";
        document.getElementById("catch-title").textContent = t("chart.catch.title", { year });
        document.getElementById("presence-title").textContent = t("chart.presence.title", { year });
        document.getElementById("catch-sub").textContent =
          t("chart.sub") + provSub + (s && s.started ? " " + t("chart.sub.season") : "");
        document.getElementById("presence-sub").textContent = t("chart.sub") + provSub;
        P.seriesChart(document.getElementById("chart-catch"), {
          rows: P.pick(rows, "catch"), prov: P.pick(prov, "catch"), measure: "catch",
          season: marks && { ...marks, threshold: s.threshold }, tip: (d) => P.tipText("catch", d),
        });
        P.seriesChart(document.getElementById("chart-presence"), {
          rows: P.pick(rows, "presence"), prov: P.pick(prov, "presence"), measure: "presence", season: marks,
          tip: (d) => P.tipText("presence", d),
        });
      }
      draw();
      P.onResize(draw);
    })
    .catch(P.fail);
})();
