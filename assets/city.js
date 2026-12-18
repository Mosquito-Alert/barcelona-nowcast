/* The city page: today's values and peak hours, the hourly forecast, and the two citywide series of this year's
   season and of the season before it. */
(function () {
  "use strict";
  const P = window.Portal, t = P.t;
  const $ = (id) => document.getElementById(id);
  P.frame("index.html", "city.title");

  // The provisional days are optional: without their file the charts end with the last day of the series. So is the
  // hourly forecast: without its file its section and the tile of the peak hours stay hidden. So are the hindcasts
  // (the seasons before the nowcast began, estimated afterwards): without them a year the nowcast did not issue
  // has no section.
  const optional = (path) => P.csv(path).catch(() => []);
  Promise.all([P.json("data/latest.json"), P.csv("data/series_citywide.csv"), P.csv("data/season.csv"),
               optional("data/provisional_citywide.csv"), optional("data/hourly_citywide.csv"),
               optional("data/hindcast_citywide.csv"), optional("data/hindcast_season.csv")])
    .then(([latest, city, season, provCity, hourly, hindCity, hindSeason]) => {
      P.status($("status"), latest);
      const years = latest.years;
      const cur = years[years.length - 1], prev = cur - 1;
      // The season of a year: as the newest issue that saw that year gave it.
      const seasonOf = (y) => { const s = season.filter((r) => r.year === y); return s.length ? s[s.length - 1] : null; };
      const inYear = (rows, y) => rows.filter((r) => r.date.getUTCFullYear() === y);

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

      const tile = (title, label, value, detail, color) =>
        `<div class="tile"><div class="title">${title}</div><div class="label">${label}</div>` +
        `<div class="value">` + (color ? `<span class="swatch" style="background:${color}"></span>` : "") + `${value}</div>` +
        `<div class="detail">${detail}</div></div>`;

      // The tiles of one day, under its name ("Today", "Yesterday" or its date): the newest day of the issue (its last
      // provisional day, which is today once the morning's run is in, else the last day of the series), and that day's
      // peak hours while the hourly forecast covers the whole of it.
      function todayTiles() {
        const lastFinal = city[city.length - 1], lastProv = provCity[provCity.length - 1];
        const prov = !!lastProv && (!lastFinal || lastProv.date > lastFinal.date);
        const last = prov ? lastProv : lastFinal;
        const block = $("today-block");
        block.hidden = !last;
        if (!last) return;
        const html = [];
        const detail = !prov ? "tile.detail" : P.isToday(last.date) ? "tile.detail.today" : "tile.detail.provisional";
        for (const m of ["catch", "presence"]) {
          const f = P.fmtValue(m);
          html.push(tile(t(`tile.${m}.title`), t(`tile.${m}.label`), f(last[m + "_mean"]),
                         t(detail, { lo: f(last[m + "_q05"]), hi: f(last[m + "_q95"]) }), P.COLOR[m]));
        }
        const iso = P.iso(last.date);
        const dayHours = hours.filter((r) => P.iso(r.date) === iso);
        const peak = dayHours.length >= 23 ? busiest(dayHours) : null;     // 23 hours on the day the clocks go forward
        if (peak) html.push(tile(t("tile.peak.title"), t("tile.peak.label"), t("tile.peak.value", peak), t("tile.peak.detail")));
        $("today-title").textContent = P.dayWord(last.date);
        $("tiles").innerHTML = html.join("");
      }

      // A season's series: the days as issued; for a year the nowcast did not issue, its hindcast.
      function seasonData(y) {
        const issued = inYear(city, y);
        if (issued.length) return { rows: issued, season: seasonOf(y), hindcast: false };
        const hc = inYear(hindCity, y);
        if (hc.length) return { rows: hc, season: hindSeason.find((r) => r.year === y) || null, hindcast: true };
        return null;
      }

      // One season's section (prefix "cur" or "prev"): its heading, its two charts, the season's start and end marked.
      // d: seasonData(y); yMax: the top of each measure's axis.
      function drawSeason(prefix, y, d, prov, yMax) {
        const sec = $("season-" + prefix);
        sec.hidden = !d;
        if (!d) return;
        const s = d.season;
        const marks = s ? { start: s.started ? s.start : null, end: s.ended ? s.end : null } : null;
        const provSub = prov.length ? " " + t("chart.sub.provisional") : "";
        const xDomain = [new Date(Date.UTC(y, 0, 1)), new Date(Date.UTC(y, 11, 31))];
        $(prefix + "-title").textContent = t("season.title", { year: y });
        $(prefix + "-catch-title").textContent = t("chart.catch.title", { year: y });
        $(prefix + "-presence-title").textContent = t("chart.presence.title", { year: y });
        $(prefix + "-catch-sub").textContent = t("chart.sub") + provSub + (s && s.started ? " " + t("chart.sub.season") : "");
        $(prefix + "-presence-sub").textContent = t("chart.sub") + provSub;
        P.seriesChart($(prefix + "-chart-catch"), {
          rows: P.pick(d.rows, "catch"), prov: P.pick(prov, "catch"), measure: "catch", xDomain, yMax: yMax.catch,
          season: marks && { ...marks, threshold: s.threshold }, tip: (r) => P.tipText("catch", r),
        });
        P.seriesChart($(prefix + "-chart-presence"), {
          rows: P.pick(d.rows, "presence"), prov: P.pick(prov, "presence"), measure: "presence", xDomain,
          yMax: yMax.presence, season: marks, tip: (r) => P.tipText("presence", r),
        });
        const note = $(prefix + "-note");
        if (note) {
          note.hidden = !d.hindcast;
          note.textContent = d.hindcast ? t("hindcast.note", { year: y, date: P.fmtDay(s && s.made) }) : "";
        }
      }

      // Both seasons on the same axes, so that they can be compared: the whole calendar year, and for each measure the
      // highest upper bound of the two.
      function drawSeasons() {
        const seasons = [["cur", cur, seasonData(cur), inYear(provCity, cur)], ["prev", prev, seasonData(prev), []]];
        const yMax = {};
        for (const m of ["catch", "presence"])
          yMax[m] = d3.max(seasons.flatMap(([, , d, prov]) => (d ? d.rows.concat(prov) : [])), (r) => r[m + "_q95"]);
        for (const [prefix, y, d, prov] of seasons) drawSeason(prefix, y, d, prov, yMax);
      }

      const dayLabel = (d) => {
        const date = P.fmtDayWeek(d);
        if (P.isToday(d)) return t("hourly.label.today", { date });
        if (P.isToday(new Date(+P.day(d) - 864e5))) return t("hourly.label.tomorrow", { date });
        return date;
      };
      // The hourly chart, shown while any of its hours is still to come.
      function drawHourly() {
        const block = $("hourly-block");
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
        $("hourly-sub").textContent = t("hourly.sub", { date: P.fmtDay(latest.issue_date) });
        P.hourlyChart($("chart-hourly"), {
          rows: hours, nights, days, now,
          tip: (d) => t("hourly.tip", { day: dayLabel(d.date), from: clock(d.hour), to: clock(d.hour + 1),
                                        value: P.fmtCatch(d.mean), lo: P.fmtCatch(d.lo), hi: P.fmtCatch(d.hi) }),
        });
        $("hourly-days").textContent = hourDays
          .map((d) => {
            const b = busiest(hours.filter((r) => P.iso(r.date) === d.date));
            return b && t("hourly.day", { day: dayLabel(d.date), total: P.fmtCatch(d.smart_trap_catch_mean),
                                           lo: P.fmtCatch(d.smart_trap_catch_q05), hi: P.fmtCatch(d.smart_trap_catch_q95), ...b });
          })
          .filter(Boolean).join(" ");
      }
      todayTiles();
      drawSeasons();
      drawHourly();
      P.onResize(() => { drawSeasons(); drawHourly(); });
    })
    .catch(P.fail);
})();
