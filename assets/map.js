/* The map page: the probability of presence of each 400 m cell for a year, from the newest fit of that year,
   with the neighbourhoods' outlines. */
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
                          P.json("data/geo/barris.geojson")])
        .then(([cells, geoCells, geoBarris]) => draw(year, cells, geoCells, geoBarris));
    })
    .catch(P.fail);

  function draw(year, cells, geoCells, geoBarris) {
    document.getElementById("map-title").textContent = t("map.title", { year });
    const byId = new Map(cells.map((c) => [c.grid_ID, c]));
    const top = P.niceTop(cells.map((c) => c.presence_mean));
    const issued = d3.max(cells, (c) => c.issue_date);
    document.getElementById("map-note").textContent = t("map.note", { issue: P.fmtDay(issued), max: P.fmtTop("presence", top) });
    const color = P.colorFn("presence", top);
    const map = P.baseMap("map");
    const f = P.fmtValue("presence");
    const tip = (id) => {
      const c = byId.get(id);
      if (!c) return id;
      return t("tip.cell", { id, value: f(c.presence_mean), lo: f(c.presence_q05), hi: f(c.presence_q95) }).replace(/\n/g, "<br>");
    };
    const shown = { type: "FeatureCollection", features: geoCells.features.filter((g) => byId.has(String(g.properties.grid_ID))) };
    const layer = L.geoJSON(shown, {
      style: (g) => ({ fillColor: color((byId.get(String(g.properties.grid_ID)) || {}).presence_mean), fillOpacity: 0.8,
                       color: "#ffffff", weight: 0.4 }),
      onEachFeature: (g, l) => {
        l.bindTooltip(() => tip(String(g.properties.grid_ID)), { sticky: true });
        l.on("mouseover", () => l.setStyle({ weight: 2, color: P.INK }));
        l.on("mouseout", () => layer.resetStyle(l));
      },
    }).addTo(map);
    const outlines = L.geoJSON(geoBarris, {
      style: { fill: false, color: P.INK2, weight: 1, opacity: 0.7 }, interactive: false,
    }).addTo(map);
    L.control.layers(null, { [t("map.outlines")]: outlines }, { collapsed: false, position: "topright" }).addTo(map);
    map.fitBounds(layer.getBounds(), { padding: [6, 6] });
    const legend = L.control({ position: "bottomright" });
    legend.onAdd = () => {
      const d = L.DomUtil.create("div", "map-legend");
      d.append(P.legend("presence", top, t("m.presence"), 220));
      return d;
    };
    legend.addTo(map);
  }
})();
