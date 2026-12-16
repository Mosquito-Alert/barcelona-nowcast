# Barcelona mosquito nowcast

Daily estimates of the activity of the tiger mosquito (*Aedes albopictus*) in Barcelona: for the whole city,
for each of its 73 neighbourhoods and, averaged over the year's days, for squares of 20 m. The site,
[labs.mosquitoalert.com/barcelona-nowcast](https://labs.mosquitoalert.com/barcelona-nowcast/), shows them as
charts and maps, in English, Catalan and Spanish. This repository holds the site's code; every estimate it has published is in
[Mosquito-Alert/barcelona-nowcast-data](https://github.com/Mosquito-Alert/barcelona-nowcast-data), with a
description of each file. The site is a preview: it is still being built, and its pages and wording may change.

The estimates come from the models of the article *Nowcasting, Hindcasting, and Forecasting Urban Vector
Mosquitoes for Public Health Decision-Making* (Palmer et al., submitted), run every morning on the newest data:
the counts of Internet-connected smart traps, the citizen-science reports of Mosquito Alert, and the ERA5-Land
weather record. Collections from BG-Sentinel traps (2018, and 2020 to 2025) calibrate the expected catch. The
estimates end about six days before the day they are published, as the weather record does.

## Licence

The site's own code is under the GNU General Public License v3.0 (`LICENSE`); the data, in their own repository,
are under the [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/)
licence. The libraries in `assets/vendor/` keep their own
licences (the files beside them): d3 and Observable Plot (ISC), Leaflet (BSD 2-Clause). The background maps
are those of the Institut Cartogràfic i Geològic de Catalunya.

## How to cite

Palmer JRB, Eritja R, Sanpera-Calbet I, Montalvo T, Encarnação J, Michaelakis A, Molina I, Bartumeus F.
Nowcasting, Hindcasting, and Forecasting Urban Vector Mosquitoes for Public Health Decision-Making. Submitted.
Code: [doi:10.5281/zenodo.24609858](https://doi.org/10.5281/zenodo.24609858).
