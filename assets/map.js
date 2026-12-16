/* The map page: the probability of presence of each 400 m cell for a year, from the newest fit of that year,
   with the neighbourhoods' outlines; and, for a year that has one, the 20 m map of the expected catch
   (data/map_20m.json: the year's newest, drawn as an image over the background map, with the GeoTIFF to download). */
(function () {
  "use strict";
  const P = window.Portal, t = P.t;
  P.frame("map.html", "map.title");

  P.json("data/latest.json")
    .then((latest) => {
      P.status(document.getElementById("status"), latest);
      const years = latest.years;
      let year = +P.getState().year || years[years.length - 1];
      if (!years.includes(year)) year = years[years.length - 1];
      if (years.length > 1) {
        const sel = document.getElementById("year");
        sel.innerHTML = years.map((y) => `<option value="${y}"${y === year ? " selected" : ""}>${y}</option>`).join("");
        sel.addEventListener("change", () => { P.setState({ year: sel.value }); location.reload(); });
        document.getElementById("year-control").hidden = false;
      }
      return Promise.all([P.csv(`data/cells_400m_${year}.csv`), P.json("data/geo/cells_400m.geojson"),
                          P.json("data/geo/barris.geojson"), P.json("data/map_20m.json").catch(() => null)])
        .then(([cells, geoCells, geoBarris, m20]) =>
          draw(year, cells, geoCells, geoBarris, ((m20 && m20.by_year) || []).find((m) => m.year === year) || null));
    })
    .catch(P.fail);

  function draw(year, cells, geoCells, geoBarris, m20) {
    const byId = new Map(cells.map((c) => [c.grid_ID, c]));
    const top = P.niceTop(cells.map((c) => c.presence_mean));
    const issued = d3.max(cells, (c) => c.issue_date);
    const color = P.colorFn("presence", top);
    const map = P.baseMap("map");
    const f = P.fmtValue("presence");
    const tip = (id) => {
      const c = byId.get(id);
      if (!c) return id;
      return t("tip.cell", { id, value: f(c.presence_mean), lo: f(c.presence_q05), hi: f(c.presence_q95) }).replace(/\n/g, "<br>");
    };
    const shown = { type: "FeatureCollection", features: geoCells.features.filter((g) => byId.has(String(g.properties.grid_ID))) };
    // The layer shown can be made transparent with a slider (in the layers box), so that the streets underneath
    // can be seen; the address keeps the choice (#t=percent).
    const ALPHA = 0.8;
    const tIn = P.getState().t;
    let alpha = tIn != null && tIn !== "" && isFinite(+tIn) ? 1 - Math.min(100, Math.max(0, +tIn)) / 100 : ALPHA;
    const cellStyle = (g) => ({ fillColor: color((byId.get(String(g.properties.grid_ID)) || {}).presence_mean),
                                fillOpacity: alpha, color: "#ffffff", weight: 0.4, opacity: alpha });
    const layer = L.geoJSON(shown, {
      style: cellStyle,
      onEachFeature: (g, l) => {
        l.bindTooltip(() => tip(String(g.properties.grid_ID)), { sticky: true });
        l.on("mouseover", () => l.setStyle({ weight: 2, color: P.INK, opacity: 1 }));
        l.on("mouseout", () => layer.resetStyle(l));
      },
    });
    // The 20 m map: an image in a pane of its own, under the outlines.
    let fine = null;
    if (m20) {
      map.createPane("fine");
      map.getPane("fine").style.zIndex = 350;
      fine = L.imageOverlay(P.dataUrl(m20.drawing.file), m20.drawing.bounds,
                            { pane: "fine", opacity: alpha, className: "map-20m", interactive: false });
    }
    const which = fine && P.getState().layer === "20m" ? "fine" : "cells";
    (which === "fine" ? fine : layer).addTo(map);
    const outlines = L.geoJSON(geoBarris, {
      style: { fill: false, color: P.INK2, weight: 1, opacity: 0.7 }, interactive: false,
    }).addTo(map);
    const base = fine ? { [t("map.layer_cells")]: layer, [t("map.layer_20m")]: fine } : null;
    const layers = L.control.layers(base, { [t("map.outlines")]: outlines }, { collapsed: false, position: "topright" }).addTo(map);
    const box = L.DomUtil.create("div", "map-transparency", layers.getContainer().querySelector(".leaflet-control-layers-list"));
    box.innerHTML = `<label for="map-transparency">${t("map.transparency")}</label>` +
      `<input id="map-transparency" type="range" min="0" max="100" step="5" value="${Math.round(100 * (1 - alpha))}">`;
    const range = box.querySelector("input");
    range.addEventListener("input", () => {
      alpha = 1 - range.value / 100;
      layer.setStyle(cellStyle);
      if (fine) fine.setOpacity(alpha);
    });
    range.addEventListener("change", () => P.setState({ t: +range.value === Math.round(100 * (1 - ALPHA)) ? null : range.value }));
    L.DomEvent.disableClickPropagation(box);
    map.fitBounds(layer.getBounds(), { padding: [6, 6] });
    let legendBox = null;
    const legend = L.control({ position: "bottomright" });
    legend.onAdd = () => (legendBox = L.DomUtil.create("div", "map-legend"));
    legend.addTo(map);

    const show = (k) => {
      const isFine = k === "fine";
      document.getElementById("map-title").textContent = isFine ? t("map.title_20m", { year }) : t("map.title", { year });
      document.getElementById("map-lede").textContent = isFine ? t("map.lede_20m") : t("map.lede");
      const note = document.getElementById("map-note");
      if (isFine) {
        note.innerHTML = t("map.note_20m_html", {
          first: P.fmtDay(m20.first_day), last: P.fmtDay(m20.last_day), issue: P.fmtDay(m20.models_fitted || m20.issued),
          max: P.fmtTop("catch", m20.drawing.top), href: P.dataUrl(m20.geotiff),
          size: P.fmtNum(m20.geotiff_bytes / 1e6, 1) });
      } else {
        note.textContent = t("map.note", { issue: P.fmtDay(issued), max: P.fmtTop("presence", top) });
      }
      legendBox.replaceChildren(isFine ? P.legend("catch", m20.drawing.top, t("m.catch"), 220)
                                       : P.legend("presence", top, t("m.presence"), 220));
    };
    map.on("baselayerchange", (e) => {
      const k = e.layer === fine ? "fine" : "cells";
      P.setState({ layer: k === "fine" ? "20m" : null });
      show(k);
    });
    show(which);
  }
})();
