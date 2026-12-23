# Live check of the routing and map data services

Checked on 2026-12-23 with a real key, from public places in 12 cities. ORS version 10.2.0, ohsome API 2.1.4.

## Loops: openrouteservice (ORS)

`POST https://api.heigit.org/openrouteservice/v2/directions/foot-walking/geojson`

```json
{
  "coordinates": [[8.694, 49.411]],
  "extra_info": ["waytype"],
  "options": { "round_trip": { "length": 3000, "points": 3, "seed": 1 } }
}
```

- The old address `api.openrouteservice.org` returns 410 Gone.
- **Lengths vary a lot.** Loops asked to be 3 km were mostly 2.7 to 4.3 km. In Mumbai some were 1.4 km and
  two were about 30 km. Every loop's real length must be checked.
- `weightings` takes plain numbers, `"green": 1`. The object form in the docs, `{"factor": 1}`, is
  rejected with code 2002.
- **The green and noise data cannot be used.** All 9 cities tested outside Germany returned exactly
  green 10 and noise 7. In the 5 of them compared with and without the weightings the route was the same.
  These look like defaults for missing data, but the API does not say so. In Heidelberg, Berlin and
  Munich the noise values varied, but green was still almost always 10.
- Errors: 404 with code 2010 when there is no street near the start, 400 with code 2004 above 100 km,
  429 after 40 requests in a minute. The provider documents 403 for a wrong key or the daily limit.
- Limit: 2,000 requests a day, 40 a minute.

## Parks and lighting: ohsome

`POST https://api.heigit.org/ohsome-api/v2/extraction/features.parquet` with `aoi`, `filter` and `time`.

- One request returns streets with their `lit` tag, parks, woods and water around the start.
- Answers are Parquet files of 0.2 to 1.7 MB for a 4 km square. `hyparquet` (MIT) reads them in about 0.1 s.
- They usually took 1 to 4 s. Several requests timed out, central London twice. The app must then show
  "unknown" and not fail.
- The answers contain the names of OpenStreetMap editors. These must be dropped at once.
- Limit: 250 requests a day.

Share of street length by lighting, within 2 km of the centre:

| City | Mapped as lit | Mapped as unlit | Unknown |
| --- | --- | --- | --- |
| Heidelberg | 52.7% | 18.4% | 29.0% |
| Mumbai | 3.1% | 0.1% | 96.8% |
| Delhi | 1.1% | 0.0% | 98.8% |
