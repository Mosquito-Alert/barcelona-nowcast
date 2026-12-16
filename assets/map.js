/* The street-level page: the newest 20 m map of a year (data/map_20m.json), the expected catch or the probability
   of presence, drawn as an image over the background map, under the neighbourhoods' outlines. A switch above the
   map chooses the measure (as on the neighbourhoods page) and with it the title and the text; a slider on the map
   makes the drawing more or less transparent, so the streets underneath can be seen. */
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
        sel.addEventListener("change", () => { P.setState({ year: sel.value }); location.reload(); });
        document.getElementById("year-control").hidden = false;
      }
      draw(maps.find((m) => m.year === year), geoBarris);
    })
    .catch(P.fail);

  function draw(m20, geoBarris) {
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
  }
})();
