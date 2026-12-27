# Data

| File | What it is | Source |
|---|---|---|
| `boundaries.json.gz` | The 150 House divisions as contested at the 2025 election, simplified so no point moves more than 5 m | AEC, via the GeoJSON conversion in [pmcau/AustralianElectorates](https://github.com/pmcau/AustralianElectorates). Rebuild with `npm run data:boundaries -- path/to/australia.geojson` |
| `roster.json` | Who sits in Parliament. Used when the Parliamentary Handbook API can't be reached | `asOf` and `source` in the file. Refresh from the Handbook API with `npm run data:roster` |
| `contacts.json` | How each member takes messages. Only the ACT, Tasmania and NT members so far; CBR-9 covers the rest | `source` on each row. `verified_on` is null until a person has checked the member's own page |

The boundaries are the ones sitting members were elected on. The AEC's 2026
redistributions of SA, Tasmania and the ACT only apply from the next general
election, so don't load them before then.

© Commonwealth of Australia (Australian Electoral Commission) 2026. The AEC gives
no warranty regarding the data's accuracy, completeness, currency or suitability
for any particular purpose. Member details: Parliament of Australia website
(CC BY-NC-ND 4.0) and the OpenAustralia Foundation.
