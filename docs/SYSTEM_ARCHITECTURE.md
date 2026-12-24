# System architecture

**Decision: keep the current architecture and extend it.** The prompt says to choose what fits the existing project.
How the app works today is in the [README](../README.md#architecture) and the
[review](audit/ARCHITECTURE_REVIEW.md).

```mermaid
flowchart TD
  subgraph Phone
    UI["Screens<br/>src/app, src/ui"] --> Rules["Calculations<br/>src/domain"]
    UI --> Local[("SQLite<br/>all original data")]
    GPS["Recording service"] --> Local
    Local -. "phase 3" .-> Outbox["Outbox<br/>sends when online"]
  end
  Outbox -. "only what is shared" .-> DB
  UI --> DB[("Supabase<br/>Postgres, access rules, sign-in")]
  DB -. "phase 3" .- Files["Supabase Storage<br/>pictures"]
  UI --> Server["Vercel server<br/>holds secret keys"]
  Server --> HeiGIT["Loop search"]
  Server -. "phase 6" .-> AI["AI summaries"]
```

Dotted lines do not exist yet.

## The prompt's suggestions, one by one

| Suggested | Decision | Why |
| --- | --- | --- |
| React Native, Expo development build, TypeScript, Expo Router | **Already used** | – |
| Own Node.js server with NestJS or Express | **Not now.** Supabase plus the small Vercel server | Access rules in the database are written and tested. An own server means rewriting them, paying for hosting and looking after it. |
| PostgreSQL | **Already used**, through Supabase | – |
| PostGIS | **With nearby routes** (phase 5 or 6). Supabase offers it. | Nothing needs it today |
| Redis | **No** | No load that needs a cache or a queue |
| TanStack Query | **With the feed** (phase 4) | Pages, caching and retries are worth a library there, not before |
| Zustand | **No** | The few shared states are small stores with tests |
| Mapbox or Google Maps | **No, keep MapLibre and OpenFreeMap** | No key, no bill, dark style. If reliability becomes a problem, only the map address changes. |
| Python, Pandas | **No** | The calculations are simple and must also work offline |
| Docker | **No** | There is no server of our own to pack |
| Automatic checks | **Added** in 0.6.0 (`.github/workflows/checks.yml`) | – |
| Error monitoring | **Phase 1, with your consent** | Reports must not contain locations |
| Modular monolith, no microservices | **Yes** | One app, one database, one small server |

If AIBO outgrows this, the interfaces in `src/services.ts` allow replacing one part at a time.

## Rules that keep it changeable

1. Screens talk to interfaces, never to libraries.
2. Calculations are plain functions without phone or network.
3. The phone holds the original. The server holds copies of what a person shares or backs up.
4. The database decides who may see what, never the app alone.
5. Database changes only add. Old app versions must keep working.
6. Secret keys exist only on the server.
