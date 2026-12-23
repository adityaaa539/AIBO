# Stage 2 plan: Suggest

Status: **waiting for approval.** Docs and terms checked on 2026-12-23. The design is in [DESIGN.md](DESIGN.md).

Stage 1 still needs its outdoor tests. A recording bug found there is fixed before Stage 2 work continues.

## Changes to the brief

| Brief | Finding | Proposal |
| --- | --- | --- |
| openrouteservice (ORS) API | The old address `api.openrouteservice.org` is shut down (HTTP 410). The service is now at `api.heigit.org/openrouteservice`. | Use the new address, in one config file. |
| Key in `.env` | A key from `.env` would be built into the APK. The provider says public apps must not contain a key: use a server, or let each user enter their own. | You paste the key once in the app's Settings. It is kept in the phone's encrypted storage. No key is in the repo or the APK, and no server is needed yet. |
| Send the start point | The provider's terms forbid sending personal data. An exact home address may count as that. | Round the start to about 100 m, so a loop starts up to about 80 m from you. No name or ID is sent. |
| Lit streets from OpenStreetMap | ORS has no lighting data. Public Overpass servers ask apps not to depend on them. | Use the ohsome API from the same provider, with the same key. It can measure lit, unlit and untagged street length along a loop. |
| `green` and `quiet` weightings | The docs contradict themselves on the format (a number, or an object with `factor`). | Test both against the live API before writing the app code. |

Terms: commercial use is allowed. The free plan allows 2,000 route requests a day and 40 a minute.
Results are CC BY-SA 4.0 and need the text "© openrouteservice by HeiGIT | Data from OpenStreetMap".
There is no uptime guarantee.

## What you will see

- A new **Suggest** tab: choose a distance (1 to 10 km) and Morning or Evening, then tap **Find loops**.
- Before the first search the app says what is sent, and to whom.
- Up to 3 loops on the map. Each shows its real length and reasons, for example "62% through green areas".
- **Walk this loop** opens Record with the loop drawn under your own route. There are no spoken directions.
- Clear messages for: no key, wrong key, daily limit reached, no connection, no loop found.

## How loops are chosen

1. Ask for 6 loops with different seeds. Morning uses the green and quiet weightings, Evening does not.
2. Drop loops far from the chosen length and loops that are nearly the same as another.
3. Rank them, and keep the best 3.
   - **Morning:** more green, less noise.
   - **Evening:** larger share of streets mapped as lit. Green stretches lower the rank unless they are mapped as lit.
4. Data that is missing is shown as "unknown" and is never counted as good. The app never calls a route "safe".

Limits: lighting is measured along a narrow strip, so a parallel street can be included. In many
places OpenStreetMap has little lighting data, and Evening loops will then mostly say "unknown".

## Structure

```text
Suggest screen --> RouteSuggester (interface)
                      |
                      +-- HeiGIT suggester --> ORS directions, ohsome lighting
                      +-- ranking and reasons (plain TypeScript, no network)
Settings       --> KeyStore (interface) --> expo-secure-store
```

There are no new phone permissions and no database change. Loops are kept in memory only.

## Steps, one commit or more each

1. **Live API check** with your key: loop request, weightings, green and noise values, lighting. Results go in `docs/`.
2. **Ranking and reasons**, tests first, including missing data.
3. **API client**, tests first, using responses saved from step 1 at a public place, not your location.
4. **Key in Settings**.
5. **Suggest screen**, with screen tests.
6. **Walk this loop** on the Record map.
7. README and a new APK. Then stop.

## Done when

- Searches in Morning and Evening show up to 3 loops with reasons, on your phone.
- Missing data says "unknown", and every error above has its own message.
- You have walked one suggested loop and it could be followed.
- Tests pass, and no key is in the repo or the APK.

## Before a public release

Asking every user for a key is fine for testing but too much for real users. A small server that holds
the key comes before release. Only the client behind `RouteSuggester` changes then.
