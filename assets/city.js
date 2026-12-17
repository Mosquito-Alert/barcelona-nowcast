/* The city page: today's values and peak hours, the hourly forecast, the season, and the year's two citywide series. */
(function () {
  "use strict";
  const P = window.Portal, t = P.t;
  P.frame("index.html", "city.title");

  // The provisional days are optional: without their file the charts end with the last day of the series. So is the
  // hourly forecast: without its file its section and the tile of the peak hours stay hidden.
  Promise.all([P.json("data/latest.json"), P.csv("data/series_citywide.csv"), P.csv("data/season.csv"),
               P.csv("data/provisional_citywide.csv").catch(() => []), P.csv("data/hourly_citywide.csv").catch(() => [])])
    .then(([latest, city, season, provCity, hourly]) => {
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

      // The hourly forecast: the hours of the newest issue's days (the day of the run and the next), Barcelona time.
      const hours = hourly
        .map((r) => ({ time: new Date(r.time_utc), date: r.date, hour: r.hour, mean: r.smart_trap_catch_mean,
                       lo: r.smart_trap_catch_q05, hi: r.smart_trap_catch_q95 }))
        .filter((r) => !isNaN(r.time) && r.mean != null)
        .sort((a, b) => a.time - b.time);
      const hourDays = (latest.hourly && latest.hourly.days) || [];
      const clock = (h) => String(h).padStart(2, "0") + ":00";
      // the three hours in a row with the largest expected catch
      const busiest = (rows) => {
        let best = -1, at = -1;
        for (let i = 0; i + 3 <= rows.length; i++) {
          const v = rows[i].mean + rows[i + 1].mean + rows[i + 2].mean;
          if (v > best) { best = v; at = i; }
        }
        return at < 0 ? null : { from: clock(rows[at].hour), to: clock(rows[at + 2].hour + 1) };
      };

      const tile = (day, label, value, detail, color) =>
        `<div class="tile">` + (day ? `<div class="day">${day}</div>` : "") + `<div class="label">${label}</div>` +
        `<div class="value">` + (color ? `<span class="swatch" style="background:${color}"></span>` : "") + `${value}</div>` +
        `<div class="detail">${detail}</div></div>`;

      // The tiles of today, whichever year is chosen: the newest day of the issue (its last provisional day, which is
      // today once the morning's run is in, else the last day of the series), named "Today", "Yesterday" or by its
      // date; and today's peak hours, while the hourly forecast covers the whole of today.
      function todayTiles() {
        const lastFinal = city[city.length - 1], lastProv = provCity[provCity.length - 1];
        const prov = !!lastProv && (!lastFinal || lastProv.date > lastFinal.date);
        const last = prov ? lastProv : lastFinal;
        const html = [];
        if (last) {
          const detail = !prov ? "tile.detail" : P.isToday(last.date) ? "tile.detail.today" : "tile.detail.provisional";
          for (const m of ["catch", "presence"]) {
            const f = P.fmtValue(m);
            html.push(tile(P.dayWord(last.date), t(`tile.${m}.label`), f(last[m + "_mean"]),
                           t(detail, { lo: f(last[m + "_q05"]), hi: f(last[m + "_q95"]) }), P.COLOR[m]));
          }
        }
        const today = hours.filter((r) => P.isToday(r.date));
        const peak = today.length >= 23 ? busiest(today) : null;     // 23 hours on the day the clocks go forward
        if (peak) html.push(tile(t("day.today"), t("tile.peak.label"), t("tile.peak.value", peak), t("tile.peak.detail")));
        document.getElementById("tiles").innerHTML = html.join("");
      }

      // The season of the chosen year, just above its chart.
      function seasonTile(s) {
        const el = document.getElementById("season-tile");
        el.hidden = !s;
        if (!s) { el.innerHTML = ""; return; }
        const value = s.started && s.ended ? t("season.ran", { start: P.fmtDayShort(s.start), end: P.fmtDayShort(s.end) })
          : s.started ? t("season.since", { start: P.fmtDayShort(s.start) }) : t("season.not_started");
        const lines = [];
        if (s.started && s.peak != null) lines.push(t("season.peak", { peak: P.fmtCatch(s.peak), date: P.fmtDay(s.peak_date) }));
        if (!s.started && s.start_expected) lines.push(t("season.expected_start", { date: P.fmtDay(s.start_expected) }));
        if (s.started && !s.ended && s.end_expected) lines.push(t("season.expected_end", { date: P.fmtDay(s.end_expected) }));
        if (s.provisional) lines.push(t("season.provisional"));
        el.innerHTML = tile(null, t("tile.season.label", { year: s.year }), value, lines.join(" "));
      }

      function draw() {
        const rows = city.filter((r) => r.date.getUTCFullYear() === year);
        if (!rows.length) return;
        const prov = provCity.filter((r) => r.date.getUTCFullYear() === year);
        const s = seasonOf(year);
        seasonTile(s);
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

      const dayLabel = (d) => {
        const date = P.fmtDayWeek(d);
        if (P.isToday(d)) return t("hourly.label.today", { date });
        if (P.isToday(new Date(+P.day(d) - 864e5))) return t("hourly.label.tomorrow", { date });
        return date;
      };
      // The hourly chart, shown while any of its hours is still to come.
      function drawHourly() {
        const block = document.getElementById("hourly-block");
        const now = new Date();
        if (!hours.length || +hours[hours.length - 1].time + 36e5 <= +now) { block.hidden = true; return; }
        block.hidden = false;
        const x0 = hours[0].time, x1 = new Date(+hours[hours.length - 1].time + 36e5);
        // night: before the first sunrise, from each sunset to the next sunrise, after the last sunset
        const sun = hourDays.map((d) => [new Date(d.sunrise_utc), new Date(d.sunset_utc)]);
        const nights = [];
        if (sun.length && sun.every((p) => !isNaN(p[0]) && !isNaN(p[1]))) {
          const edges = [x0, ...sun.flat(), x1];
          for (let i = 0; i + 1 < edges.length; i += 2) if (edges[i + 1] > edges[i]) nights.push({ from: edges[i], to: edges[i + 1] });
        }
        const isos = [...new Set(hours.map((r) => P.iso(r.date)))];
        const days = isos.map((iso) => ({ at: hours.find((r) => P.iso(r.date) === iso).time, label: dayLabel(iso) }));
        document.getElementById("hourly-sub").textContent = t("hourly.sub", { date: P.fmtDay(latest.issue_date) });
        P.hourlyChart(document.getElementById("chart-hourly"), {
          rows: hours, nights, days, now,
          tip: (d) => t("hourly.tip", { day: dayLabel(d.date), from: clock(d.hour), to: clock(d.hour + 1),
                                        value: P.fmtCatch(d.mean), lo: P.fmtCatch(d.lo), hi: P.fmtCatch(d.hi) }),
        });
        document.getElementById("hourly-days").textContent = hourDays
          .map((d) => {
            const b = busiest(hours.filter((r) => P.iso(r.date) === d.date));
            return b && t("hourly.day", { day: dayLabel(d.date), total: P.fmtCatch(d.smart_trap_catch_mean),
                                           lo: P.fmtCatch(d.smart_trap_catch_q05), hi: P.fmtCatch(d.smart_trap_catch_q95), ...b });
          })
          .filter(Boolean).join(" ");
      }
      todayTiles();
      draw();
      drawHourly();
      P.onResize(() => { draw(); drawHourly(); });
    })
    .catch(P.fail);
})();
