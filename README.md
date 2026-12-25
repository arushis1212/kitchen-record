# Kitchen Record

Check a restaurant's health inspections before you go.

It started with a plate of momos. Three days after we ate them, the place was shut down over a terrible inspection. The warning signs may well have been public already, but nobody checks a city data portal before lunch.

## What it does

- **Tells you what to know before you go**: how the latest inspection went, whether inspectors closed the place in the last two years, and which problems keep coming up.
- **Searches five cities at once** by restaurant name, street, or both, and flags recent closures in the results.
- **Shows the whole record** for a place: every score, violation, closure and reopening the city has published, on a timeline and as a list.
- **Lists recent closures** on the front page.
- **Finds other records at the same address**, which can turn up the same kitchen under an earlier name.
- **Already ate there?** Pick the day and it tells you what inspectors found before and after.

## Where the records come from

The browser asks each city's open data service directly. There is no server, no database, no account and no API key.

| City | Goes back | Result | Closures published |
| --- | --- | --- | --- |
| [New York City](https://data.cityofnewyork.us/d/43nn-pn8j) | About 3 years, active places only | Points and a letter grade | Yes, with reopenings |
| [Chicago](https://data.cityofchicago.org/d/4ijn-s7e5) | 2010 | Pass, Pass with conditions, Fail | No |
| [Seattle and King County](https://data.kingcounty.gov/d/r878-4sxa) | 2021 | Points, red and blue violations | Yes |
| [San Francisco](https://data.sf.gov/d/tvy3-wexg) | 2016, joined from three datasets | Pass, Conditional pass, Closure | Yes |
| [Austin](https://data.austintexas.gov/d/ecmv-9xxi) | 3 years | Score out of 100 | No, and no violations |

Limits worth knowing:

- New York deletes a restaurant's record once it goes out of business, so a place that shut for good may not be there.
- San Francisco gave places new ids in each dataset. Older visits are matched by name and address, and search only finds places inspected since 2024.
- Chicago vendors without a licence number are left out because they cannot be told apart.
- Each city scores differently. The site shows the city's own result and does not invent a rating that compares them.

## Run it

Needs Node 22 or newer.

```bash
npm install
npm run dev
```

| Command | What it checks |
| --- | --- |
| `npm run test:coverage` | Parsing, history logic and pages, with a coverage floor |
| `npm run build && npm run test:e2e` | The built site in a desktop and a phone browser (first run `npx playwright install chromium`) |
| `npm run test:live` | Every city's real service, to catch a changed dataset |

## Add a city

Any city on Socrata takes one file. Copy `src/lib/cities/austin.ts`, set the dataset and column names, write a `parse` function that turns rows into places, and add it to `src/lib/cities/index.ts`. Then add its host to `connect-src` in `index.html`.

## Publish it

The build is plain static files in `dist/`. For GitHub Pages, set **Settings > Pages > Source** to **GitHub Actions**, then run the **Publish to GitHub Pages** workflow.

Kitchen Record is not run by any health department. Records can contain mistakes, and an inspection describes one day.
