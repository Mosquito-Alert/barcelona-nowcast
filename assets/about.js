/* The about page: the files to download (with the newest outlook's, 20 m map's and hindcast's), the newest data of
   each source, and the recent runs. */
(function () {
  "use strict";
  const P = window.Portal, t = P.t;
  P.frame("about.html", "about.title");

  Promise.all([P.json("data/latest.json"), P.csv("data/runs.csv"), P.json("data/outlook.json").catch(() => null),
              P.json("data/map_20m.json").catch(() => null), P.csv("data/hindcast_season.csv").catch(() => [])])
    .then(([latest, runs, outlook, m20, hindSeason]) => {
      const fine = m20 && m20.by_year && m20.by_year.length ? m20.by_year[m20.by_year.length - 1] : null;
      // the newest year's hindcast, for the link to its record
      const hind = hindSeason.length && hindSeason[hindSeason.length - 1].models_as_of ? hindSeason[hindSeason.length - 1] : null;
      P.status(document.getElementById("status"), latest);
      const years = latest.years;
      const issue = P.day(latest.issue_date);
      const issueDir = `archive/as_issued/${P.iso(issue).replace(/-/g, "/")}/`;
      const files = [["data/series_citywide.csv", "file.series_citywide"]]
        .concat(years.map((y) => [`data/series_barris_${y}.csv`, "file.series_barris"]))
        .concat([["data/provisional_citywide.csv", "file.provisional_citywide"],
                 ["data/provisional_barris.csv", "file.provisional_barris"]])
        .concat(latest.hourly ? [["data/hourly_citywide.csv", "file.hourly_citywide"]] : [])
        .concat([["data/season.csv", "file.season"]])
        .concat(years.map((y) => [`data/cells_400m_${y}.csv`, "file.cells"]))
        .concat([["data/geo/barris.geojson", "file.geo_barris"], ["data/geo/cells_400m.geojson", "file.geo_cells"],
                 ["data/runs.csv", "file.runs"], [issueDir + "run_record.json", "file.archive"]])
        .concat(outlook ? [["data/outlook_citywide.csv", "file.outlook_citywide"]]
          .concat(outlook.typical_year ? [["data/outlook_typical_year.csv", "file.outlook_typical_year"]] : [])
          .concat(outlook.figure ? [[outlook.figure, "file.outlook_figure"]] : [])
          .concat([[outlook.folder + "outlook_record.json", "file.outlook_archive"]]) : [])
        .concat(fine ? [["data/map_20m.json", "file.map_20m"], [fine.geotiff, (fine.bands || []).includes("presence_mean") ? "file.map_20m_tif" : "file.map_20m_tif_catch"],
                        [fine.folder + "map_record.json", "file.map_20m_archive"]] : [])
        .concat(fine && fine.cells && fine.cells.file ? [[fine.cells.file, "file.map_20m_cells"]] : [])
        .concat(hind ? [["data/hindcast_citywide.csv", "file.hindcast_citywide"], ["data/hindcast_season.csv", "file.hindcast_season"],
                        [`archive/hindcasts/${hind.year}/${P.iso(P.day(hind.models_as_of))}/hindcast_record.json`, "file.hindcast_archive"]] : []);
      document.getElementById("files").innerHTML = files.map(([href, key]) =>
        `<dt><a href="${P.dataUrl(href)}">${href.replace(/^data\//, "")}</a></dt><dd>${t(key)}</dd>`).join("");

      document.getElementById("latest-text").innerHTML =
        t("about.latest_html", { issue: P.fmtDay(latest.issue_date), last: P.fmtDay(latest.last_day) });
      const inp = latest.inputs || {};
      const rows = ["weather", "mosquito_alert_reports", "smart_traps", "sampling_effort"]
        .map((k) => [t("input." + k), inp[k] ? P.fmtDay(inp[k]) : "–"])
        .concat([[t("input.bg"), t("input.bg.value")]]);
      document.getElementById("inputs").innerHTML =
        "<tbody>" + rows.map(([a, b]) => `<tr><th scope="row">${a}</th><td>${b}</td></tr>`).join("") + "</tbody>";

      const recent = runs.slice(0, 30);
      document.getElementById("runs").innerHTML =
        `<thead><tr><th>${t("runs.started")}</th><th>${t("runs.outcome")}</th><th>${t("runs.days")}</th><th>${t("runs.note")}</th></tr></thead>` +
        "<tbody>" + recent.map((r) => {
          const days = r.days ? t("runs.days.value", { n: r.days, first: P.fmtDayShort(r.first_day), last: P.fmtDay(r.last_day) }) : "";
          const note = (r.note || "").replace(/[<>&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" }[c]));
          return `<tr><td>${r.started}</td><td>${t("outcome." + r.outcome)}</td><td>${days}</td><td>${note}</td></tr>`;
        }).join("") + "</tbody>";
    })
    .catch(P.fail);
})();
