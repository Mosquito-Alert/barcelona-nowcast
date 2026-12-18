/* The street-level page: the newest 20 m map of a year (data/map_20m.json), the expected catch or the probability
   of presence, drawn as an image over the background map, under the neighbourhoods' outlines. A switch above the
   map chooses the measure (as on the neighbourhoods page) and with it the title and the text; a slider on the map
   makes the drawing more or less transparent, so the streets underneath can be seen.
   A click (or tap) on the map chooses a 400 m cell (John, 18 December 2026): how it compares with the city, from the
   map's means over the cells (data/map_20m_cells_YYYY.csv), and its season. In the models a place differs from the
   city by a level that holds all year, and the weather is the city's: a cell's expected catch is the city's times the
   cell's ratio on every day, and its probability of presence the city's moved by a constant on the log-odds scale,
   the constant that brings it to the map's value for the cell over the map's days. The expected catch goes no higher
   than the count model's cap (latest.json's count_cap): a cell that reaches it is flat there, and its factor is the
   one that keeps its mean over the map's days. */
(function () {
  "use strict";
  const P = window.Portal, t = P.t;
  P.frame("map.html", "nav.map");

  Promise.all([P.json("data/latest.json"), P.json("data/map_20m.json").catch(() => null),
               P.json("data/geo/barris.geojson")])
    .then(([latest, m20, geoBarris]) => {
      P.status(document.getElementById("status"), latest);
      const maps = (m20 && m20.by_year) || [];
      if (!maps.length) {
        document.getElementById("map-title").textContent = t("nav.map");
        document.getElementById("map-note").textContent = t("map.none");
        return;
      }
      const years = maps.map((m) => m.year);
      let year = +P.getState().year;
      if (!years.includes(year)) year = years[years.length - 1];
      if (years.length > 1) {
        const sel = document.getElementById("year");
        sel.innerHTML = years.map((y) => `<option value="${y}"${y === year ? " selected" : ""}>${y}</option>`).join("");
        sel.addEventListener("change", () => { P.setState({ year: sel.value, cell: null }); location.reload(); });
        document.getElementById("year-control").hidden = false;
      }
      draw(maps.find((m) => m.year === year), geoBarris, latest);
    })
    .catch(P.fail);

  function draw(m20, geoBarris, latest) {
    const year = m20.year;
    // One drawing per measure; files written before 17 December 2026 have the catch's only, as "drawing".
    const drawings = m20.drawings || (m20.drawing ? { catch: m20.drawing } : {});
    const measures = ["catch", "presence"].filter((k) => drawings[k]);
    if (!measures.length) {
      document.getElementById("map-title").textContent = t("nav.map");
      document.getElementById("map-note").textContent = t("map.none");
      return;
    }
    let measure = measures.includes(P.getState().measure) ? P.getState().measure : measures[0];
    const map = P.baseMap("map");
    map.createPane("fine");
    map.getPane("fine").style.zIndex = 350;                     // under the outlines
    // Transparency: the address keeps the reader's choice (#t=percent).
    const ALPHA = 0.8;
    const tIn = P.getState().t;
    let alpha = tIn != null && tIn !== "" && isFinite(+tIn) ? 1 - Math.min(100, Math.max(0, +tIn)) / 100 : ALPHA;
    const images = {};
    for (const k of measures) {
      images[k] = L.imageOverlay(P.dataUrl(drawings[k].file), drawings[k].bounds,
                                 { pane: "fine", opacity: alpha, className: "map-20m", interactive: false });
    }
    images[measure].addTo(map);
    const outlines = L.geoJSON(geoBarris, {
      style: { fill: false, color: P.INK2, weight: 1, opacity: 0.7 }, interactive: false,
    }).addTo(map);
    const layers = L.control.layers(null, { [t("map.outlines")]: outlines }, { collapsed: false, position: "topright" })
      .addTo(map);
    const box = L.DomUtil.create("div", "map-transparency", layers.getContainer().querySelector(".leaflet-control-layers-list"));
    box.innerHTML = `<label for="map-transparency">${t("map.transparency")}</label>` +
      `<input id="map-transparency" type="range" min="0" max="100" step="5" value="${Math.round(100 * (1 - alpha))}">`;
    const range = box.querySelector("input");
    range.addEventListener("input", () => {
      alpha = 1 - range.value / 100;
      for (const k of measures) images[k].setOpacity(alpha);
    });
    range.addEventListener("change", () => P.setState({ t: +range.value === Math.round(100 * (1 - ALPHA)) ? null : range.value }));
    L.DomEvent.disableClickPropagation(box);
    map.fitBounds(images[measure].getBounds(), { padding: [6, 6] });
    let legendBox = null;
    const legend = L.control({ position: "bottomright" });
    legend.onAdd = () => (legendBox = L.DomUtil.create("div", "map-legend"));
    legend.addTo(map);

    let place = null;                                            // the 400 m cells, once their files are in
    const buttons = document.querySelectorAll("#measure button");
    if (measures.length > 1) document.getElementById("measure-control").hidden = false;
    buttons.forEach((b) => b.addEventListener("click", () => {
      const k = b.dataset.m;
      if (k === measure || !images[k]) return;
      map.removeLayer(images[measure]);
      measure = k;
      images[measure].addTo(map);
      P.setState({ measure });
      show();
      if (place) place.redraw();
    }));
    const hasPresence = (m20.bands || []).includes("presence_mean");
    const show = () => {
      const top = drawings[measure].top;
      document.getElementById("map-title").textContent = t("map.title." + measure, { year });
      document.getElementById("map-lede").textContent = t("map.lede." + measure);
      document.getElementById("map-note").innerHTML = t("map.note_20m_html", {
        first: P.fmtDay(m20.first_day), last: P.fmtDay(m20.last_day), issue: P.fmtDay(m20.models_fitted || m20.issued),
        max: P.fmtTop(measure, top), href: P.dataUrl(m20.geotiff), size: P.fmtNum(m20.geotiff_bytes / 1e6, 1),
        contents: t(hasPresence ? "map.tif.both" : "map.tif.catch") });
      legendBox.replaceChildren(P.legend(measure, top, t("m." + measure), 220));
      buttons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.m === measure)));
    };
    show();
    // The map works without the cells: they come with the maps made known to the portal from 18 December 2026.
    if (m20.cells && m20.cells.file)
      cells(map, m20, geoBarris, latest, layers, () => measure)
        .then((p) => { place = p; })
        .catch((err) => console.warn("the 400 m cells could not be drawn:", err));
  }

  // ---- the 400 m cells: a click shows how a cell compares with the city, and its season at its own level ----
  function cells(map, m20, geoBarris, latest, layers, getMeasure) {
    const info = m20.cells, year = m20.year;
    const $ = (id) => document.getElementById(id);
    const optional = (path) => P.csv(path).catch(() => []);
    return Promise.all([P.json("data/geo/cells_400m.geojson"), P.csv(info.file), optional("data/hindcast_citywide.csv"),
                        optional("data/series_citywide.csv"), optional("data/provisional_citywide.csv"),
                        optional("data/hindcast_season.csv"), optional("data/season.csv")])
      .then(([geoCells, rows, hind, issued, prov, hindSeason, season]) => {
        const byId = new Map(rows.map((r) => [String(r.grid_ID), r]));
        const names = new Map(geoBarris.features.map((f) => [String(f.properties.barri), f.properties.name]));
        // The city's series of the map's year as the city page draws it: from the year's newest hindcast and the days
        // issued after it, else as issued; then the provisional days. Its season likewise.
        const inYear = (rs) => rs.filter((r) => r.date.getUTCFullYear() === year);
        const hindRows = inYear(hind);
        const city = hindRows.length ? hindRows : inYear(issued);
        const lastDay = city.length ? city[city.length - 1].date : null;
        const cityProv = inYear(prov).filter((r) => !lastDay || r.date > lastDay);
        const seasonRow = (hindRows.length ? hindSeason.find((r) => r.year === year) : null) ||
          season.filter((r) => r.year === year).pop() || null;
        const newest = cityProv.length ? cityProv[cityProv.length - 1] : city.length ? city[city.length - 1] : null;
        const first = P.day(m20.first_day), last = P.day(m20.last_day);

        // The probability of presence: the constant on the log-odds scale that brings the mean of the city's series over
        // the map's days to a value (by bisection: the mean grows with the constant). The city's own constant, the
        // series against the map's whole city, is about 0; a cell's is taken relative to it.
        const logit = (p) => { const q = Math.min(1 - 1e-9, Math.max(1e-9, p)); return Math.log(q / (1 - q)); };
        const expit = (x) => 1 / (1 + Math.exp(-x));
        const lc = city.filter((r) => r.date >= first && r.date <= last && r.presence_mean != null)
          .map((r) => logit(r.presence_mean));
        const shiftTo = (target) => {
          let lo = -30, hi = 30;
          for (let k = 0; k < 60; k++) {
            const mid = (lo + hi) / 2;
            if (d3.mean(lc, (x) => expit(x + mid)) < target) lo = mid; else hi = mid;
          }
          return (lo + hi) / 2;
        };
        const base = lc.length ? shiftTo(info.city.presence_mean) : 0;
        // The expected catch: the city's times a factor, no higher than the count model's cap when the run recorded
        // it. The factor is the cell's ratio on the map; for a cell that reaches the cap on some of the map's days it
        // is the factor that keeps the cell's mean over those days at its ratio times the city's (by bisection).
        const cc = latest && latest.count_cap;
        const cap = cc && cc.per_trap_day_mean > 0 ? +cc.per_trap_day_mean : null;
        const cityCatch = city.filter((r) => r.date >= first && r.date <= last && r.catch_mean != null).map((r) => r.catch_mean);
        const factorOf = (ratio) => {
          if (!cap || !cityCatch.length || ratio * d3.max(cityCatch) <= cap) return ratio;
          const target = ratio * d3.mean(cityCatch);
          let lo = ratio, hi = ratio * 1e4;
          for (let k = 0; k < 60; k++) {
            const mid = Math.sqrt(lo * hi);
            if (d3.mean(cityCatch, (x) => Math.min(mid * x, cap)) < target) lo = mid; else hi = mid;
          }
          return Math.sqrt(lo * hi);
        };
        const levels = new Map();
        const levelOf = (c) => {
          if (!levels.has(c.grid_ID))
            levels.set(c.grid_ID, { factor: factorOf(c.catch_ratio),
                                    shift: lc.length ? shiftTo(c.presence_mean) - base : null });
          return levels.get(c.grid_ID);
        };
        // A cell's value on a day of the city's series.
        const at = (lv, m, r) => {
          const v = r[m + "_mean"];
          if (v == null) return null;
          if (m === "catch") return cap ? Math.min(lv.factor * v, cap) : lv.factor * v;
          return lv.shift == null ? null : expit(logit(v) + lv.shift);
        };
        // Values: the expected catch as everywhere; the probability of presence with two decimals below 1%; the ratio
        // with two significant digits.
        const fmt = (m) => (m === "presence" ? (x) => P.fmtPct(x, x != null && x < 0.01 ? 2 : 1) : P.fmtCatch);
        const fmtRatio = (x) => (x > 0 ? P.fmtNum(x, Math.min(3, Math.max(0, 1 - Math.floor(Math.log10(x))))) : P.fmtNum(x, 2));
        const titleOf = (c) => {
          const name = c.barri != null ? names.get(String(c.barri)) : null;
          return name ? t("place.title", { barri: name }) : t("place.title.none");
        };
        const dayOf = (r) => (cityProv.includes(r) ? t("place.provisional", { day: P.dayWord(r.date) }) : P.dayWord(r.date));
        const dayLine = (c, m) => {
          const v = newest ? at(levelOf(c), m, newest) : null;
          return v == null ? "" : t(`place.day.${m}_html`, { day: dayOf(newest), value: fmt(m)(v), city: fmt(m)(newest[m + "_mean"]) });
        };

        // The cells on the map: an invisible layer that takes the clicks and shows the cell under the pointer; their
        // outlines, which the reader can show; the chosen cell, outlined.
        map.createPane("cells");
        map.getPane("cells").style.zIndex = 420;                 // above the neighbourhoods, under the popups
        const feats = geoCells.features.filter((f) => byId.has(String(f.properties.grid_ID)));
        const fc = { type: "FeatureCollection", features: feats };
        const lines = L.geoJSON(fc, { pane: "cells", interactive: false,
                                      style: { fill: false, color: P.INK2, weight: 0.6, opacity: 0.6 } });
        layers.addOverlay(lines, t("map.cells"));
        const HIDDEN = { stroke: false, fill: true, fillColor: "#000000", fillOpacity: 0 };
        const HOVER = { stroke: true, color: P.INK, weight: 1.5, opacity: 0.9 };
        const hit = L.geoJSON(fc, {
          pane: "cells", style: () => HIDDEN,
          onEachFeature: (f, lyr) => {
            lyr.on("mouseover", () => lyr.setStyle(HOVER));
            lyr.on("mouseout", () => hit.resetStyle(lyr));
            lyr.on("click", (e) => choose(String(f.properties.grid_ID), e.latlng));
          },
        }).addTo(map);
        let chosen = null, outline = null, popup = null;

        function popupHtml() {
          const c = chosen, m = getMeasure();
          const lineA = m === "catch" ? t("popup.catch_html", { ratio: fmtRatio(c.catch_ratio) })
            : t("popup.presence_html", { value: fmt(m)(c.presence_mean), city: fmt(m)(info.city.presence_mean) });
          const lineB = dayLine(c, m);
          return `<strong>${titleOf(c)}</strong><br>${lineA}` + (lineB ? `<br>${lineB}` : "") +
            `<br><button type="button" class="link-button" data-go="place">${t("popup.more")}</button>`;
        }
        map.on("popupopen", (e) => {
          const b = e.popup.getElement() && e.popup.getElement().querySelector("[data-go]");
          if (b) b.addEventListener("click", () => $("place").scrollIntoView({ behavior: "smooth", block: "start" }));
        });

        function choose(id, latlng) {
          const c = byId.get(id);
          const f = feats.find((g) => String(g.properties.grid_ID) === id);
          if (!c || !f) return;
          chosen = c;
          if (outline) map.removeLayer(outline);
          outline = L.geoJSON(f, { pane: "cells", interactive: false,
                                   style: { fill: false, color: P.INK, weight: 2.5, opacity: 1 } }).addTo(map);
          P.setState({ cell: id });
          redraw();
          // the map moves so that the popup stays below the box of layers in the top corner (on a phone it would
          // open under it)
          const top = layers.getContainer().offsetHeight + 16;
          if (latlng) popup = L.popup({ maxWidth: 280, autoPanPaddingTopLeft: L.point(10, top) })
            .setLatLng(latlng).setContent(popupHtml()).openOn(map);
        }

        // The panel under the map: the cell against the city over the map's days, the newest day, and the season.
        function redraw() {
          if (popup && map.hasLayer(popup) && chosen) popup.setContent(popupHtml());
          if (!chosen) return;
          const c = chosen, m = getMeasure(), f = fmt(m), lv = levelOf(c);
          $("place-title").textContent = titleOf(c);
          const avg = m === "catch"
            ? t("place.avg.catch_html", { first: P.fmtDay(first), last: P.fmtDay(last), value: f(c.catch_mean),
                                          ratio: fmtRatio(c.catch_ratio), city: f(info.city.catch_mean) })
            : t("place.avg.presence_html", { first: P.fmtDay(first), last: P.fmtDay(last), value: f(c.presence_mean),
                                             city: f(info.city.presence_mean) });
          const today = dayLine(c, m);
          $("place-text").innerHTML = avg + (today ? "<br>" + today : "");
          const block = $("place-chart-block");
          block.hidden = !city.length || (m === "presence" && lv.shift == null);
          if (!block.hidden) {
            const pick = (rs) => rs.map((r) => ({ date: r.date, mean: at(lv, m, r), lo: null, hi: null, city: r[m + "_mean"] }));
            const ref = (rs) => rs.map((r) => ({ date: r.date, mean: r[m + "_mean"] }));
            // the season's start and end are the city's (its rule does not change when the series is multiplied)
            const s = seasonRow;
            const marks = s ? { start: s.started ? s.start : null, end: s.ended ? s.end : null } : null;
            $("place-chart-title").textContent = t("place.chart." + m, { year });
            const key = (color, text) => `<span class="key"><span class="line" style="border-color:${color}"></span>${text}</span>`;
            $("place-legend").innerHTML = key(P.COLOR[m], t("place.key.cell")) + key("#8c8c8c", t("w.city"));
            P.seriesChart($("place-chart"), {
              rows: pick(city), prov: pick(cityProv), ref: ref(city), refProv: ref(cityProv), measure: m,
              xDomain: [new Date(Date.UTC(year, 0, 1)), new Date(Date.UTC(year, 11, 31))], season: marks,
              tip: (d) => t("place.tip", { date: P.fmtDay(d.date), value: f(d.mean), city: f(d.city) }),
            });
          }
          // the days on which the cell is at the cap, among those drawn
          const capped = m === "catch" && cap ? city.concat(cityProv).filter((r) => r.catch_mean != null && lv.factor * r.catch_mean > cap).length : 0;
          $("place-note").textContent = t("place.note", { id: c.grid_ID }) +
            (capped ? " " + t("place.cap", { n: capped, cap: P.fmtNum(cap, 0) }) : "");
          $("place").hidden = false;
          $("place-hint").hidden = true;
        }

        $("place-hint").textContent = t("place.hint");
        $("place-hint").hidden = false;
        P.onResize(() => { if (chosen) redraw(); });
        // A cell in the address (#cell=…) is chosen again, without its popup.
        const asked = P.getState().cell;
        if (asked && byId.has(String(asked))) choose(String(asked), null);
        return { redraw };
      });
  }
})();
