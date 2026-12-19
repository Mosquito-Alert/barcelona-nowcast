/* The city page, in three parts (John, 18 December 2026): the nowcast (today's tiles: the expected catch, the
   probability of presence, and the season with today's activity level), the forecast (today and tomorrow hour by
   hour, with their peak hours; the six days after today, hour by hour; the seasonal outlook, assets/outlook.js), and
   the hindcast (this season and the one before, estimated afterwards with the newest models: this season's each
   week, continued by the days issued since). A part with nothing to show is hidden. The measures are the region's
   (assets/region.js: Barcelona's catch and presence; a region of the temporal tier, the catch of one smart trap), and so
   is the season's rule (Barcelona's, on the catch; none in a region of the temporal tier). */
(function () {
  "use strict";
  const P = window.Portal, t = P.t;
  const $ = (id) => document.getElementById(id);
  const R = P.REGION, measures = R.measures, seasonMeasure = R.season_measure || null;
  // The chart blocks of each season, one per measure (the season's note under the last, and under this season's the
  // note on the typical year), and a reading paragraph for each measure: written before the frame fills in the words.
  const seasonBlocks = (prefix) => measures.map((m, i) =>
    `<div class="chart-block">\n        <h4 class="chart-title" id="${prefix}-${m}-title"></h4>\n` +
    `        <p class="sub" id="${prefix}-${m}-sub"></p>\n        <div class="chart" id="${prefix}-chart-${m}"></div>\n` +
    (i === measures.length - 1 ? `        <p class="note" id="${prefix}-note"></p>\n` +
      (prefix === "cur" ? '        <p class="note" data-i18n="typical_year"></p>\n' : "") : "") + "      </div>").join("\n      ");
  $("cur-blocks").outerHTML = seasonBlocks("cur");
  $("prev-blocks").outerHTML = seasonBlocks("prev");
  $("read-measures").outerHTML = measures.map((m) => `<p data-i18n-html="read.${m}_html"></p>`).join("\n    ");
  P.frame("index.html", "city.title");

  // Only latest.json, the series and the season (where the region has a season's rule) are needed. Without the provisional days the charts end with the last
  // day of the series; without the hourly forecast its two sections stay hidden; so does the outlook without its
  // files. Without this year's hindcast its season is drawn from the days as issued; without last year's, it is hidden.
  const optional = (path) => P.csv(path).catch(() => []);
  Promise.all([P.json("data/latest.json"), P.csv("data/series_citywide.csv"),
               seasonMeasure ? P.csv("data/season.csv") : Promise.resolve([]),
               optional("data/provisional_citywide.csv"), optional("data/hourly_citywide.csv"),
               optional("data/hindcast_citywide.csv"), optional("data/hindcast_season.csv"),
               P.json("data/outlook.json").catch(() => null), optional("data/outlook_citywide.csv"),
               optional("data/outlook_typical_year.csv")])
    .then(([latest, city, season, provCity, hourly, hindCity, hindSeason, outInfo, outRows, outTypical]) => {
      P.status($("status"), latest);
      const years = latest.years;
      const cur = years[years.length - 1], prev = cur - 1;
      const inYear = (rows, y) => rows.filter((r) => r.date.getUTCFullYear() === y);
      // The season of a year: from its newest hindcast, found again on the days issued after it, when there is one;
      // else as the newest issue that saw that year gave it.
      const issuedSeason = (y) => { const s = season.filter((r) => r.year === y); return s.length ? s[s.length - 1] : null; };
      const hindSeasonOf = (y) => hindSeason.find((r) => r.year === y) || null;
      const seasonOf = (y) => (inYear(hindCity, y).length ? hindSeasonOf(y) : null) || issuedSeason(y);

      // The hourly forecast: the hours of the newest issue's days (the day of the run and the six after it), Barcelona
      // time. The first two days are drawn on their own, the six after the day of the run together.
      const hours = hourly
        .map((r) => ({ time: new Date(r.time_utc), date: r.date, hour: r.hour, mean: r.smart_trap_catch_mean,
                       lo: r.smart_trap_catch_q05, hi: r.smart_trap_catch_q95 }))
        .filter((r) => !isNaN(r.time) && r.mean != null)
        .sort((a, b) => a.time - b.time);
      const hourDays = (latest.hourly && latest.hourly.days) || [];
      const isoOf = (r) => P.iso(r.date);
      const dayIsos = [...new Set(hours.map(isoOf))];
      const near = new Set(dayIsos.slice(0, 2)), week = new Set(dayIsos.slice(1));
      const nearHours = hours.filter((r) => near.has(isoOf(r)));
      // the week's chart only when it reaches beyond the first: at least three days after the day of the run
      const weekHours = week.size >= 3 ? hours.filter((r) => week.has(isoOf(r))) : [];
      // both hourly charts on the same axis, so that their days can be compared
      const hourTop = d3.max(nearHours.concat(weekHours), (r) => r.hi);
      const clock = (h) => String(h).padStart(2, "0") + ":00";
      // the three hours in a row with the largest expected catch, on a day the forecast covers whole
      const busiest = (rows) => {
        if (rows.length < 23) return null;                               // 23 hours on the day the clocks go forward
        let best = -1, at = -1;
        for (let i = 0; i + 3 <= rows.length; i++) {
          const v = rows[i].mean + rows[i + 1].mean + rows[i + 2].mean;
          if (v > best) { best = v; at = i; }
        }
        return at < 0 ? null : { from: clock(rows[at].hour), to: clock(rows[at + 2].hour + 1) };
      };

      // The activity level of a day's citywide expected catch, against the peak of a typical year (latest.json's
      // activity: low below a third of it, medium to two thirds, high above); null without the thresholds. Each level
      // has its colour (the status colours: good, warning, critical) and a meter of one, two or three bars, and is
      // always named in words, so that the colour never carries it alone.
      const act = latest.activity;
      const levelOf = (x) => (!act || x == null || isNaN(x) ? null
        : x < act.medium_from ? "low" : x < act.high_from ? "medium" : "high");
      const LEVELS = { low: { bars: 1, color: "#0aac23" }, medium: { bars: 2, color: "#fbb315" }, high: { bars: 3, color: "#dc3c3d" } };
      const meter = (lv) =>
        `<svg class="meter" viewBox="0 0 22 20" width="22" height="20" aria-hidden="true">` +
        [0, 1, 2].map((i) => `<rect x="${i * 8}" y="${12 - i * 5}" width="6" height="${8 + i * 5}" rx="1.5" ` +
                             `fill="${i < LEVELS[lv].bars ? LEVELS[lv].color : "#dcdcdc"}"/>`).join("") + `</svg>`;

      const tile = (title, label, value, detail, color, extra) =>
        `<div class="tile"><div class="title">${title}</div><div class="label">${label}</div>` +
        `<div class="value">` + (color ? `<span class="swatch" style="background:${color}"></span>` : "") + `${value}</div>` +
        (extra || "") + `<div class="detail">${detail}</div></div>`;

      // The season tile: in season or not on the newest day of the series (by the season's rule, on the year's
      // series), and the day's activity level.
      function seasonTile(day) {
        const s = seasonOf(day.date.getUTCFullYear());
        const inSeason = !!s && !!s.started && !s.ended;
        const detail = s && s.ended ? t("tile.season.ended", { date: P.fmtDay(s.end) })
          : inSeason ? t("tile.season.began", { date: P.fmtDay(s.start) })
          : s && s.start_expected ? t("tile.season.expected", { date: P.fmtDay(s.start_expected) })
          : t("tile.season.not_begun");
        const lv = levelOf(day.catch_mean);
        const level = lv ? `<div class="level level-${lv}">${meter(lv)}<span>${t("tile.level", { level: t("level." + lv) })}</span></div>` : "";
        return tile(t("tile.season.title"), t("tile.season.label"), t(inSeason ? "tile.season.in" : "tile.season.off"),
                    detail, null, level);
      }

      // The tiles of one day, under its name ("Today", "Yesterday" or its date): the newest day of the issue (its last
      // provisional day, which is today once the morning's run is in, else the last day of the series).
      function todayTiles() {
        const lastFinal = city[city.length - 1], lastProv = provCity[provCity.length - 1];
        const prov = !!lastProv && (!lastFinal || lastProv.date > lastFinal.date);
        const last = prov ? lastProv : lastFinal;
        const block = $("today-block");
        block.hidden = !last;
        if (!last) return;
        const html = [];
        const detail = !prov ? "tile.detail" : P.isToday(last.date) ? "tile.detail.today" : "tile.detail.provisional";
        for (const m of measures) {
          const f = P.fmtValue(m);
          html.push(tile(t(`tile.${m}.title`), t(`tile.${m}.label`), f(last[m + "_mean"]),
                         t(detail, { lo: f(last[m + "_q05"]), hi: f(last[m + "_q95"]) }), P.COLOR[m]));
        }
        if (seasonMeasure) html.push(seasonTile(last));
        $("today-title").textContent = P.dayWord(last.date);
        $("tiles").innerHTML = html.join("");
      }

      // This year's season from its newest hindcast and the days issued after it, else from the days as issued; the
      // year before from its hindcast. The series as first issued stays in the data files, for measuring the skill of
      // the nowcast.
      function issued(y) {
        const rows = inYear(city, y);
        return rows.length ? { rows, season: issuedSeason(y), hindcast: false } : null;
      }
      function hindcast(y) {
        const rows = inYear(hindCity, y);
        return rows.length ? { rows, season: hindSeasonOf(y), hindcast: true } : null;
      }

      // The note under a season's charts: how it was estimated.
      function seasonNote(y, d) {
        if (!d.hindcast) return t("hindcast.note.issued");
        const s = d.season;
        const made = P.fmtDay(s && s.made);
        if (y < years[0]) return t("hindcast.note", { year: y, date: made });
        const own = d.rows.filter((r) => r.source !== "issued");
        const asof = own.length ? P.fmtDay(own[own.length - 1].date) : "";
        return t("hindcast.note.current", { made, asof }) + (s && s.issued_days > 0 ? " " + t("hindcast.note.after") : "");
      }

      // One season's section (prefix "cur" or "prev"): its heading, a chart for each measure, the season's start and end
      // marked (the season's measure also carries its threshold and the sentence on the marks).
      // d: hindcast(y) or issued(y); yMax: the top of each measure's axis.
      function drawSeason(prefix, y, d, prov, yMax) {
        const sec = $("season-" + prefix);
        sec.hidden = !d;
        if (!d) return;
        const s = d.season;
        const marks = s ? { start: s.started ? s.start : null, end: s.ended ? s.end : null } : null;
        const provSub = prov.length ? " " + t("chart.sub.provisional") : "";
        // the calendar year; for a region whose series begins this year (no season before it to compare with), from
        // the month of its first day
        const first = R.first_day ? new Date(R.first_day + "T00:00:00Z") : null;
        const from = first && y === cur && first.getUTCFullYear() === y ? first.getUTCMonth() : 0;
        const xDomain = [new Date(Date.UTC(y, from, 1)), new Date(Date.UTC(y, 11, 31))];
        $(prefix + "-title").textContent = t("season.title", { year: y });
        for (const m of measures) {
          const own = m === seasonMeasure;
          $(`${prefix}-${m}-title`).textContent = t(`chart.${m}.title`, { year: y });
          $(`${prefix}-${m}-sub`).textContent = t("chart.sub") + provSub + (own && s && s.started ? " " + t("chart.sub.season") : "");
          P.seriesChart($(`${prefix}-chart-${m}`), {
            rows: P.pick(d.rows, m), prov: P.pick(prov, m), measure: m, xDomain, yMax: yMax[m],
            season: own ? marks && { ...marks, threshold: s.threshold } : marks, tip: (r) => P.tipText(m, r),
          });
        }
        $(prefix + "-note").textContent = seasonNote(y, d);
      }

      // Both seasons on the same axes, so that they can be compared: the whole calendar year, and for each measure the
      // highest upper bound of the two. The provisional days follow this year's series. The season before is drawn
      // from its hindcast, else from its days as issued (a region whose record began before this year).
      function drawSeasons() {
        const curD = hindcast(cur) || issued(cur);
        const last = curD ? curD.rows[curD.rows.length - 1].date : null;
        const prov = inYear(provCity, cur).filter((r) => !last || r.date > last);
        const seasons = [["cur", cur, curD, prov], ["prev", prev, hindcast(prev) || issued(prev), []]];
        const yMax = {};
        for (const m of measures)
          yMax[m] = d3.max(seasons.flatMap(([, , d, p]) => (d ? d.rows.concat(p) : [])), (r) => r[m + "_q95"]);
        for (const [prefix, y, d, p] of seasons) drawSeason(prefix, y, d, p, yMax);
      }

      const dayLabel = (d) => {
        const date = P.fmtDayWeek(d);
        if (P.isToday(d)) return t("hourly.label.today", { date });
        if (P.isToday(new Date(+P.day(d) - 864e5))) return t("hourly.label.tomorrow", { date });
        return date;
      };
      // Night: before the first sunrise, from each sunset to the next sunrise, after the last sunset.
      function nights(days, x0, x1) {
        const sun = days.map((d) => [new Date(d.sunrise_utc), new Date(d.sunset_utc)]);
        const out = [];
        if (sun.length && sun.every((p) => !isNaN(p[0]) && !isNaN(p[1]))) {
          const edges = [x0, ...sun.flat(), x1];
          for (let i = 0; i + 1 < edges.length; i += 2) if (edges[i + 1] > edges[i]) out.push({ from: edges[i], to: edges[i + 1] });
        }
        return out;
      }
      const hourTip = (d) => t("hourly.tip", { day: dayLabel(d.date), from: clock(d.hour), to: clock(d.hour + 1),
                                               value: P.fmtCatch(d.mean), lo: P.fmtCatch(d.lo), hi: P.fmtCatch(d.hi) });
      // An hourly section, shown while any of its hours is still to come; false when hidden.
      function hourlySection(block, rows) {
        const open = rows.length > 0 && +rows[rows.length - 1].time + 36e5 > Date.now();
        $(block).hidden = !open;
        return open;
      }

      // Today and tomorrow (the day of the run and the next): their peak hours above the chart, and a line for each day
      // below it with its total.
      function drawHourly() {
        const rows = nearHours;
        if (!hourlySection("hourly-block", rows)) return;
        const x0 = rows[0].time, x1 = new Date(+rows[rows.length - 1].time + 36e5);
        const days = hourDays.filter((d) => near.has(d.date));
        const peakWord = (iso) => (P.isToday(iso) ? "hourly.peak.today"
          : P.isToday(new Date(+P.day(iso) - 864e5)) ? "hourly.peak.tomorrow" : "hourly.peak.day");
        const peaks = [...near]
          .map((iso) => { const b = busiest(rows.filter((r) => isoOf(r) === iso)); return b && t(peakWord(iso), { day: P.fmtDayWeek(iso), ...b }); })
          .filter(Boolean);
        $("hourly-peak").hidden = !peaks.length;
        $("hourly-peak").innerHTML = peaks.length ? t("hourly.peak_html", { list: peaks.join(t("hourly.peak.sep")) }) : "";
        $("hourly-sub").textContent = t("hourly.sub", { date: P.fmtDay(latest.issue_date) });
        P.hourlyChart($("chart-hourly"), {
          rows, nights: nights(days, x0, x1), now: new Date(), yMax: hourTop, tip: hourTip,
          days: [...near].map((iso) => ({ at: rows.find((r) => isoOf(r) === iso).time, label: dayLabel(iso) })),
        });
        $("hourly-days").textContent = days
          .map((d) => t("hourly.day", { day: dayLabel(d.date), total: P.fmtCatch(d.smart_trap_catch_mean),
                                         lo: P.fmtCatch(d.smart_trap_catch_q05), hi: P.fmtCatch(d.smart_trap_catch_q95) }))
          .join(" ");
      }

      // The six days after the day of the run, hour by hour, and as a table: each day's total and peak hours.
      function drawWeek() {
        const rows = weekHours;
        if (!hourlySection("week-block", rows)) return;
        const el = $("chart-week");
        const narrow = (el.clientWidth || 640) < 560;
        const x0 = rows[0].time, x1 = new Date(+rows[rows.length - 1].time + 36e5);
        const days = hourDays.filter((d) => week.has(d.date));
        $("week-sub").textContent = t("week.sub", { date: P.fmtDay(latest.issue_date) });
        P.hourlyChart(el, {
          rows, nights: nights(days, x0, x1), now: new Date(), yMax: hourTop, tip: hourTip,
          tickHours: narrow ? [12] : [6, 12, 18],
          days: [...week].map((iso) => ({ at: rows.find((r) => isoOf(r) === iso).time,
                                          label: narrow ? P.fmtWeekdayDay(iso) : P.fmtDayWeek(iso) })),
        });
        const f = P.fmtCatch;
        $("week-table").innerHTML =
          `<thead><tr><th scope="col">${t("week.col.day")}</th><th scope="col">${t("week.col.total")}</th>` +
          `<th scope="col">${t("week.col.peak")}</th></tr></thead><tbody>` +
          days.map((d) => {
            const b = busiest(rows.filter((r) => isoOf(r) === d.date));
            return `<tr><td>${dayLabel(d.date)}</td>` +
              `<td>${t("week.cell.total", { total: f(d.smart_trap_catch_mean), lo: f(d.smart_trap_catch_q05), hi: f(d.smart_trap_catch_q95) })}</td>` +
              `<td>${b ? t("week.cell.peak", b) : "–"}</td></tr>`;
          }).join("") + "</tbody>";
      }

      // The reading note on the activity levels, with the thresholds of latest.json; hidden without them.
      function levelNote() {
        const el = $("read-level");
        el.hidden = !act;
        if (act) el.innerHTML = t("read.level_html", { peak: P.fmtCatch(act.typical_peak), medium: P.fmtCatch(act.medium_from),
                                                       high: P.fmtCatch(act.high_from) });
      }

      // Each part is shown when any of its sections is.
      function parts() {
        const any = (ids) => ids.some((id) => !$(id).hidden);
        $("part-nowcast").hidden = !any(["today-block"]);
        $("part-forecast").hidden = !any(["hourly-block", "week-block", "outlook"]);
        $("part-hindcast").hidden = !any(["season-cur", "season-prev"]);
      }

      // The parts are shown before their charts are drawn, so that the charts take the width of the page.
      $("part-nowcast").hidden = false; $("part-forecast").hidden = false; $("part-hindcast").hidden = false;
      todayTiles();
      drawHourly();
      drawWeek();
      // the outlook compares with the seasons as the hindcast part shows them (from their hindcasts, when there are any)
      const shownRows = (y) => { const d = hindcast(y) || issued(y); return d ? d.rows : []; };
      const drawOutlook = P.outlook(outInfo, outRows, outTypical, [prev, cur].flatMap(shownRows));
      drawSeasons();
      levelNote();
      parts();
      // the outlook's old page sends the reader to #outlook
      if (location.hash === "#outlook" && !$("outlook").hidden) $("outlook").scrollIntoView();
      P.onResize(() => {
        drawHourly(); drawWeek();
        if (drawOutlook) drawOutlook();
        drawSeasons();
        parts();
      });
    })
    .catch(P.fail);
})();
