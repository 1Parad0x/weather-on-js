# City weather

Check the current weather and today’s forecast in a city’s local time, in English or Russian.

[Open the demo](https://1parad0x.github.io/weather-on-js/)

<img src="docs/weather.png" width="420" alt="Clear evening in Vienna with local time, temperatures and sunset">

## Run locally

Open `index.html` in a recent browser. Enter a city and press **Enter** or **Search**. If several places match, choose one from the list. Switch languages without repeating the search.

## How local time works

[Open-Meteo](https://open-meteo.com/en/docs) returns local clock readings for the forecast location. The app formats the calendar date separately so the browser’s time zone can’t shift the forecast to another day. The clear-sky icon uses the city’s day or night flag. A dash means sunrise or sunset is unavailable.

Searches go directly to Open-Meteo. Its [city search](https://open-meteo.com/en/docs/geocoding-api) uses [GeoNames](https://www.geonames.org/). Weather values are model estimates rounded for display. Data is licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The [free API](https://open-meteo.com/en/terms) is rate-limited and intended for non-commercial use.

## Offline tests

Use Node.js 24 and npm.

```sh
npm ci
npm run verify
```

The tests use local fixtures and mocked requests. When a push to `main` passes verification, [GitHub Actions](.github/workflows/verify.yml) publishes only the HTML, CSS, scripts and icons to GitHub Pages.

## License

The original code is [MIT licensed](LICENSE). Weather and location data are credited above. The origin of the existing PNG files in `icons/` is unconfirmed. They are excluded from the code license.
