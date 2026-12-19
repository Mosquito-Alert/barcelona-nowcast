/* The region the pages show (docs/regional-portals-plan.md). This file is Barcelona's. A region's site gets its own,
   written from regions/<id>.yml by scripts/regions/build_portal.sh, with its words in assets/i18n.region.js. */
window.PORTAL_REGION = {
  id: "barcelona",
  tz: "Europe/Madrid",
  data: "../barcelona-nowcast-data/",
  languages: ["en", "ca", "es"],
  pages: ["index.html", "barris.html", "map.html", "about.html"],
  measures: ["catch", "presence"],
  season_measure: "catch",
  inputs: ["weather", "mosquito_alert_reports", "smart_traps", "sampling_effort", "bg"],
  // the statement and logos of the funders under every page (assets/portal.js; John, 19 December 2026)
  funding_footer: true,
};
