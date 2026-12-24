# Development roadmap

Replaces the order in [audit/UPGRADE_ROADMAP.md](audit/UPGRADE_ROADMAP.md). The phases are those of the master prompt.
T numbers: [TECHNICAL_DEBT.md](audit/TECHNICAL_DEBT.md). Each phase ends with tests, updated documents, a new app version
and the owner's approval.

## Phase 1: Foundation (complete)

| Part | State |
| --- | --- |
| Analysis, architecture, planning documents | Done |
| Design system, icons, AIBO name and app icon, new navigation | Done in 0.6.0 |
| Home and Progress with real data | Done in 0.6.0 |
| Shared twice (T1), altitude and speed lost (T4), blank screens (T6) | Fixed in 0.6.0 |
| Automatic checks on GitHub (T11) | Done |
| Email sign-up, password reset | **Left out for now.** Decided 2026-12-24: Google only |
| Profile with user name and preferred sports, stricter database (T7, T10) | Done in 0.7.0 |
| Crash reports without locations | Open. Needs a service and the owner's approval, at the latest before phase 7 |

## Phase 2: Activity engine (built in 0.8.0, outdoor tests open)

Plan and results: [PLAN-PHASE-2.md](PLAN-PHASE-2.md). Only tuning the filter (T15) is left.

Sports with their own rules (T9), GPS warning and quality (T2), current pace and speed, elevation gain, faster
recording for long activities (T5), filter tuned with real walks (T15), simulation mode, GPX export (T3).
**Needs the outdoor tests.** Without them the numbers are only tested on artificial data.

## Phase 3: Core product (first half built in 0.9.0)

Plan and results: [PLAN-PHASE-3.md](PLAN-PHASE-3.md). Names and notes, splits, charts and backup are done. The rest is 0.10.0.

Names and notes, splits, charts, elevation profile, photos, full profile, optional backup, sending when back online.

## Phase 4: Social

Following, feed, kudos, comments, notifications, reporting. **Needs the test with two people** of what exists.

## Phase 5: Performance and competition

Months, years, records, goals, streaks with rest days, badges, challenges, saved routes.

## Phase 6: Differentiation

The best ideas from [INNOVATION_BACKLOG.md](INNOVATION_BACKLOG.md).

## Phase 7: Production

Security review, performance, Google Play release, paid plans if AIBO becomes commercial.

## Decisions for the owner

| # | Question | Needed for | Recommendation |
| --- | --- | --- | --- |
| 1 | Email sign-up? **Decided: Google only for now.** | Later | When it comes back: Supabase's own mail service sends [2 emails an hour](https://supabase.com/docs/guides/auth/rate-limits) and is meant for the project team. Real use needs a mail service and normally a domain of your own. |
| 2 | Followers: must each one be accepted, or can anyone follow? | Phase 4 | Accept each one, public only if a person chooses it |
| 3 | Personal project or commercial product? | Phase 7, subscription page | Decide before charging money. Vercel's free plan is for non-commercial use. |
| 4 | Backup? **Decided: a file that you save yourself.** | – | Android's own backup could be added later |
| 5 | iPhone version? | Later | Android first. iPhone needs a paid Apple developer account. |

## Biggest risks

| Risk | What we do |
| --- | --- |
| **GPS and battery on real phones.** Nothing has been measured outdoors yet. | Outdoor tests before phase 2 ends |
| **Leaking where someone lives** | Hidden ends, preview, access rules with tests |
| **Free services** pause, have limits or no guarantee | Everything important works offline, paid plans before a public launch |
| **Too much at once** | Small phases, nothing counts as done because its screen exists |
| **Segment patents** | Legal advice first |
| **Unwanted content** once people can comment | Block and report from the first day |
| **Losing the signing key** | Without it no update can be installed. The owner keeps a copy. |
