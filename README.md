# Barcelona mosquito nowcast

Daily estimates of the activity of the tiger mosquito (*Aedes albopictus*) in Barcelona: for the whole city,
for each of its 73 neighbourhoods and for cells of 400 m. The site,
[labs.mosquitoalert.com/barcelona-nowcast](https://labs.mosquitoalert.com/barcelona-nowcast/), shows them as
charts and maps; this repository holds the site and every estimate it has published. The site is a preview:
it is still being built, and its pages and wording may change.

The estimates come from the models of the article *Nowcasting, Hindcasting, and Forecasting Urban Vector
Mosquitoes for Public Health Decision-Making* (Palmer et al., submitted), run every morning on the newest data:
the counts of Internet-connected smart traps, the citizen-science reports of Mosquito Alert, and the ERA5-Land
weather record. Collections from BG-Sentinel traps (2018, and 2020 to 2025) calibrate the expected catch. The
estimates end about six days before the day they are published, as the weather record does.

## The data

Everything is plain CSV or GeoJSON. Dates are days in Barcelona. In `data/`, values are rounded to four
significant digits; the archive keeps them as published.

| File | What it holds |
|---|---|
| `data/series_citywide.csv` | The citywide estimates of every day as first published: the expected catch per trap-day and the probability of presence, each with its 90% interval (`_q05`, `_q95`), and the day each was published (`issue_date`). |
| `data/series_barris_YYYY.csv` | The same for each neighbourhood (`barri`: the city's two-digit code), one file per year. |
| `data/season.csv` | The season as each morning's issue saw it: start, end, peak and threshold, by the article's rule. |
| `data/cells_400m_YYYY.csv` | The 400 m cells of a year: the probability of presence with its 90% interval, from the newest fit of that year. |
| `data/geo/barris.geojson` | The neighbourhoods' outlines, from the city's open data (simplified), with their districts. |
| `data/geo/cells_400m.geojson` | The outlines of the 400 m cells (`grid_ID`). |
| `data/runs.csv` | One line for each morning's run: when it started and what it did. |
| `data/latest.json` | The newest issue at a glance. |
| `archive/as_issued/YYYY/MM/DD/` | Every morning's issue exactly as published, never revised: the new days of the city's and the neighbourhoods' series, the season, the 400 m cells, the run's record (the newest data of each source, the models' summaries, the software) and checksums (`SHA256SUMS`). |

Each day's estimate is kept as it was first published: later data do not revise it. That makes it possible to
check the nowcasts against what happened with exactly what was known each morning.

**Expected catch per trap-day**: the number of female tiger mosquitoes that a BG-Sentinel trap would catch in
a day, averaged over the area. **Probability of presence**: the probability, from the Mosquito Alert model,
that tiger mosquitoes are present at a place on that day, averaged over the area. Both are at the level of a
typical year: each year's own level is left out of the estimates, as in the article, because it cannot be known
while the season is in progress.

## Licence

The data in `data/` and `archive/` are under the
[Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/) licence. The
site's own code is under the GNU General Public License v3.0 (`LICENSE`). The libraries in `assets/vendor/` keep their own
licences (the files beside them): d3 and Observable Plot (ISC), Leaflet (BSD 2-Clause). The background maps
are those of the Institut Cartogràfic i Geològic de Catalunya.

## How to cite

Palmer JRB, Eritja R, Sanpera-Calbet I, Montalvo T, Encarnação J, Michaelakis A, Molina I, Bartumeus F.
Nowcasting, Hindcasting, and Forecasting Urban Vector Mosquitoes for Public Health Decision-Making. Submitted.
Code: [doi:10.5281/zenodo.24609858](https://doi.org/10.5281/zenodo.24609858).
