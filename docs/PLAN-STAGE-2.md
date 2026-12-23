# Stage 2 plan: Suggest

Status: **steps 1 to 6 are built and tested on a computer.** Still open: putting the server online, the
new APK, and testing on a phone. The key is kept on a small server (decided 2026-12-23).
Docs and terms checked on 2026-12-23. Test results are in [ROUTING-API.md](ROUTING-API.md). The design is in [DESIGN.md](DESIGN.md).

Stage 1 still needs its outdoor tests. A recording bug found there is fixed before Stage 2 work continues.

## Changes to the brief

| Brief | Finding | Proposal |
| --- | --- | --- |
| openrouteservice (ORS) API | The old address `api.openrouteservice.org` is shut down (HTTP 410). The service is now at `api.heigit.org/openrouteservice`. | Use the new address, in one config file. |
| Key in `.env` | A key from `.env` would be built into the APK. The provider says public apps must not contain a key: use a server, or let each user enter their own. | See "Decision" below. |
| Send the start point | The provider's terms forbid sending personal data. An exact home address may count as that. | Round the start to about 100 m, so a loop starts up to about 80 m from you. No name or ID is sent. |
| Lit streets from OpenStreetMap | ORS has no lighting data. Public Overpass servers ask apps not to depend on them. | Use the ohsome API from the same provider, with the same key. |
| `green` and `quiet` weightings | In the cities tested outside Germany they changed nothing, and the API returned the same fixed values each time. Using them would give made-up reasons. | Do not use them. Measure parks, woods, water and main roads from OpenStreetMap data along each loop. |

Terms: commercial use is allowed. The free plan allows 2,000 route requests a day and 40 a minute.
Results are CC BY-SA 4.0 and need the text "© openrouteservice by HeiGIT | Data from OpenStreetMap".
There is no uptime guarantee.

## Decision: a small server keeps the key

| | Small server (chosen) | Key in Settings |
| --- | --- | --- |
| App users | Only allow permissions | Each creates an account and pastes a key |
| Daily limit | About 250 searches shared by everyone | About 250 searches for each user |
| Your brief | Changes "no backend in Stage 2" | No backend |
| Security | Key never leaves the server. It stores and logs no locations, and limits requests. | Key is encrypted on each phone |

The suggestion code is the same for both, so changing later is possible.

## What you will see

- A new **Suggest** tab: choose a distance (1 to 10 km) and Morning or Evening, then tap **Find loops**.
- Before the first search the app says what is sent, and to whom.
- Up to 3 loops on the map. Each shows its real length and reasons, for example "62% beside parks or water".
- **Walk this loop** opens Record with the loop drawn under your own route. There are no spoken directions.
- Clear messages for: too many searches, daily limit reached, no connection, no loop found.

## How loops are chosen

1. Ask for 6 loops with different seeds, and once for the parks, lighting and streets around the start.
2. Measure each loop against that map data. Drop loops far from the chosen length and loops that are nearly the same as another.
3. Rank them, and keep the best 3.
   - **Morning:** more of the loop beside parks, woods or water, and less along main roads.
   - **Evening:** larger share of streets mapped as lit. Green stretches lower the rank unless they are mapped as lit.
4. Data that is missing is shown as "unknown" and is never counted as good. The app never calls a route "safe".

Limits: noise is not measured, so the app says "away from main roads" and not "quiet". In many places
OpenStreetMap has little lighting data (under 4% of streets in central Delhi and Mumbai). Evening loops
there will mostly say "lighting unknown" and are ranked by main roads and green areas instead.

## Structure

```text
Suggest screen --> RouteSuggester (interface)
                      |
                      +-- client --> ORS loops, ohsome map data (on the server)
                      +-- measuring, ranking and reasons (plain TypeScript, no network)
```

There are no new phone permissions and no database change. Loops are kept in memory only.

## Steps, one commit or more each

1. **Live API check** (done).
2. **Ranking and reasons**, tests first, including missing data.
3. **API client**, tests first, using responses saved from step 1 at a public place, not your location.
4. **Server**, tested here first. It goes online only after the owner agrees.
5. **Suggest screen**, with screen tests.
6. **Walk this loop** on the Record map.
7. README and a new APK. Then stop.

## Done when

- Searches in Morning and Evening show up to 3 loops with reasons, on your phone.
- Missing data says "unknown", and every error above has its own message.
- You have walked one suggested loop and it could be followed.
- Tests pass, and no key is in the repo or the APK.

## Before a public release

Check the hosting plan's terms, ask the provider about a higher limit, and get advice on whether a
rounded start point counts as personal data under their terms.
