# Phase 2 plan: Activity engine

Status: **approved 2026-12-24 with the recommended decisions. Steps 1 to 8 are built** (AIBO 0.8.0). Step 9 waits for
outdoor recordings. It follows
[DEVELOPMENT_ROADMAP.md](DEVELOPMENT_ROADMAP.md); T numbers are from [TECHNICAL_DEBT.md](audit/TECHNICAL_DEBT.md).

## What you will see

- **Four sports** on the Record tab: walk, run, ride, hike. Your preferred sports come first.
- **While recording:** current pace, or speed in km/h for rides, and the climb so far.
- **GPS status:** good, weak, searching, or location switched off, with a sentence that says what to do.
- **After recording:** climb, and speed instead of pace for rides.
- **You tab:** the 12-week chart for all sports or for one.
- **Export** one activity or all of them as a GPX file, which other fitness apps can open.

Old walks stay walks, and their distance does not change with the new sports.

## Rules for each sport

| | Walk | Run | Ride | Hike |
| --- | --- | --- | --- | --- |
| Faster than this is a GPS jump | 25 km/h, as today | 35 km/h | 100 km/h | 25 km/h |
| Shown as | Pace | Pace | Speed | Pace |
| Steps | Yes | Yes | No, they would be wrong | Yes |
| Counts for the friends' weekly distance | Yes | Yes | See decision 1 | Yes |

These are first values. They are design choices and get checked with real recordings.

## What I found while planning

| Finding | How sure | What follows |
| --- | --- | --- |
| Adding up every small rise gives nonsense: 455 to 1,212 m of climb in a completely flat hour, with a height error of 3 to 8 m. Smoothed, and counting only climbs of 10 m or more, the same hour gives 1 to 49 m, and a real 100 m hill 97 to 104 m. | Simulated | Smooth first, show climb as "about", and as unknown when the phone's heights are poor |
| When the phone has no height, speed or accuracy, the recording gets **0** instead of "missing" (T19) | Read in the code of expo-location 58 | Treat these as missing, also in recordings made since 0.6.0 |
| The heights are measured from a mathematical earth shape, not from sea level. The two differ by tens of metres in many places. | [Expo documentation](https://docs.expo.dev/versions/latest/sdk/location/) | Show the climb, which is not affected. Do not show "height above sea level". |
| With the screen off, readings arrive about once a minute | Set by us on purpose | The GPS status can only be trusted while the app is open |
| Every reading loads and calculates everything again (T5) | Measured in the audit | Calculate only what is new, before long rides are possible |

## Decisions

| # | Question | Recommendation |
| --- | --- | --- |
| 1 | Do rides count for the weekly distance with friends? | **No.** 30 km on a bike would beat every walker. Only walk, run and hike count. A ride leaderboard can come with the challenges in phase 5. |
| 2 | Can runs, rides and hikes be shared with friends right away? | **Yes.** It needs one small SQL file, run by you, that adds the sport to shared activities. Without it friends would see a ride as a walk. |
| 3 | Build now, or wait for an outdoor walk? | **Build now.** The last step, tuning the filter, waits for real recordings. |

## Steps

Each step starts with failing tests and ends with a commit.

1. **Sports** (T9): phone database version 4 with `walks.sport`, rules for each sport, choice on the Record tab.
2. **Faster recording** (T5): keep the running activity in memory and add only new points. The result must be the
   same as today's calculation, checked on the same recordings.
3. **GPS status** (T2), and missing values are no longer 0 (T19).
4. **Current pace or speed, and climb.** Current pace comes from the last 30 seconds. Without fresh readings it shows "–".
5. **Export** (T3) with Expo's file and sharing libraries. Pauses stay visible as gaps.
6. **Sharing with a sport**, weekly distance on foot only, chart by sport. Needs your SQL file.
7. **Simulation** for development: replays a route as if it were recorded. It is not part of the app you install.
8. Documents and AIBO 0.8.0. Then stop.
9. **Tune the filter** (T15) after your outdoor recordings, as 0.8.1.

## Done means

- A six-hour recording handles a new point as fast as a short one.
- A simulated ride at 30 km/h is within 3% of the real distance. Today it loses about 21%.
- Distances of existing walks are exactly as before.
- A flat hour never shows more than 50 m of climb in the simulation, and missing heights show as unknown.
- An exported file can be read back in a test with the same points, times and pauses.
- Version 0.7.0 keeps working with the changed database.

Outdoors, the goal stays a distance within 5%. **That can only be confirmed by you.**

## Checked

| Goal | Result |
| --- | --- |
| Six hours as fast as a short recording | 0.17 ms for a new point after six hours, 0.10 ms after six minutes. Before: 37 ms. Measured on a computer. |
| Ride at 30 km/h within 3% | Yes, simulated |
| Old distances unchanged | The same for 300 random recordings, old against new calculation |
| Flat hour under 50 m of climb | Yes, simulated. Missing heights show as unknown. |
| Exported file can be read back | Yes, in a test and with a second program (gpxpy) |
| 0.7.0 works with the changed database | Its way of sharing and reading is tested against the new rules. Not tried online. |
| Distance outdoors within 5% | **Open** |

## What you do by hand

1. Run one SQL file and install 0.8.0, when step 8 is reached.
2. Record outdoors: 15 to 20 minutes on a route of known length, ideally one walk and one ride. A walk recorded with
   0.7.0 can be exported later too.
3. If you like, send me the exported file for tuning. **It contains the exact route, so do not start or end at home.** I
   will not put it into the public repository. The known and the shown distance alone also help.

## Privacy

- An exported file contains the exact route **with start and end** and times of day. The app says so before it is created.
  You choose where it goes; AIBO sends it nowhere.
- Shared activities get the sport, nothing else new. Climb and speed are not shared.

## Not in this phase

- **A warning with the screen off.** It needs notifications and is only reliable with more tests on your phone.
- **Automatic pause**, gym activities, heart rate and watches.
- **Charts, splits and names** for activities: phase 3.
- **Restoring from a file, or a backup online:** phase 3. Until then the export saves your routes, but AIBO cannot read
  them back in.
- **Climb from the air pressure sensor.** More precise, but not every phone has one. Worth a look if GPS heights disappoint.
