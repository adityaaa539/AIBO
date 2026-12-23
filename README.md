# AIBO

An Android app that records walks and jogs: route, distance, time, pace and steps.
Everything stays on your phone. There is no account and no server.

**Status: Stage 1 (Track).** The code is written and its automated tests pass. The outdoor tests
[below](#outdoor-tests) still have to be done on a real phone.

Design: [docs/DESIGN.md](docs/DESIGN.md) · Plan: [docs/PLAN-STAGE-1.md](docs/PLAN-STAGE-1.md)

## Set up (Windows)

You need no accounts and no API keys.

1. Install [Node.js](https://nodejs.org) 22.13 or newer.
2. Install JDK 17, for example [Microsoft OpenJDK 17](https://learn.microsoft.com/java/openjdk/download).
   Set `JAVA_HOME` to its folder.
3. Install [Android Studio](https://developer.android.com/studio). In **SDK Manager** install
   *Android SDK Platform 37*, *Build-Tools 37* and *Platform-Tools*. Set `ANDROID_HOME` to
   `%LOCALAPPDATA%\Android\Sdk` and add `%ANDROID_HOME%\platform-tools` to `Path`.
4. On the phone (Android 8 or newer): **Settings → About phone**, tap **Build number** seven times.
   Then switch on **USB debugging** in **Developer options**, connect the cable and accept the prompt.
5. Check that the phone is listed as `device`:

   ```bash
   adb devices
   ```

6. In the project folder:

   ```bash
   npm install
   ```

   ```bash
   npm run android:release
   ```

   The first build takes long because it downloads and compiles the Android libraries.

Use a short folder path such as `C:\dev\AIBO`. Long Windows paths can break the native build.

If you were given an APK file, you can skip all of this: open the file on the phone and allow the
installation. It needs a 64-bit ARM phone, which nearly all current phones are.

The release version runs without the laptop, so use it outdoors. `npm run android` installs a
development version that loads its code from the laptop and does not work away from it.

### On the phone, before the first walk

1. Open **Settings** in AIBO and tap **Connect Health Connect**. On Android 14 and newer the phone
   itself counts steps, but only after an app has been connected. On older phones, install Health
   Connect from the Play Store and an app that writes steps to it, such as Google Fit or Samsung Health.
2. Tap **Start** and allow **precise** location **while using the app**.
3. If a recording has gaps: **Settings → Open app settings → Battery → Unrestricted**.

## Checks

```bash
npm test
```

```bash
npm run typecheck
```

```bash
npm run lint
```

## Architecture

```mermaid
flowchart TD
  UI["Screens<br/>src/app, src/ui"] --> Session["WalkSession<br/>start, pause, recover"]
  UI --> Map["MapView<br/>src/map"]
  UI --> WalkSteps["loadWalkSteps"]
  UI --> Repo["WalkRepository"]
  UI --> Domain["Distance, pace, time<br/>src/domain"]
  Session --> Recorder["LocationRecorder"]
  Session --> Repo
  WalkSteps --> Source["StepSource"]
  Recorder --> Location["expo-location<br/>foreground service"]
  Location -- "points, also without a screen" --> Session
  Repo --> SQLite[("SQLite on the phone")]
  Source --> HC["Health Connect"]
  Map --> MapLibre["MapLibre + OpenFreeMap"]
```

Screens never call a library for location, steps, storage or maps. `src/services.ts` is the one
place that picks the implementations.

- **Raw points are kept.** Every GPS point is stored with its accuracy. Distance is calculated from
  them, so better filter rules also improve old walks. The rules are in `src/domain/config.ts`;
  increase `TRACK_RULES_VERSION` when you change them.
- **Distance filter.** Ignores points less accurate than 25 m, jumps faster than 25 km/h and
  movements under 8 m. Pauses and gaps over one minute are not joined by a line.
- **Interrupted walks.** Points are saved as they arrive. If Android closes the app, you can resume,
  finish or discard the walk when you open it again.
- **Database changes** go at the end of the list in `src/storage/migrations.ts`.

### Permissions

| Permission | Why |
| --- | --- |
| Precise location, while using the app | Route and distance. Background location is not requested. |
| Foreground service (location) | Keeps recording while the screen is off. |
| Notifications | Shows that recording is on. Recording also works if you refuse. |
| Read steps (Health Connect) | Steps during a walk. Nothing else is read or written. |
| Internet, network state, Wi-Fi state | Map tiles. |
| Vibrate | Added by the Expo template. AIBO does not use it. |

## Known limits

- Steps arrive late, because phones write them in batches. For five minutes after a walk the app
  shows them as incomplete. If there is no data it says so.
- Steps cover the whole walk from start to finish, including pauses.
- The map needs internet. OpenFreeMap is free but has no uptime guarantee, and it sees which area
  you look at. Recording works offline.
- Some phone makers stop background apps even with a foreground service. After a phone restart,
  recording does not continue by itself.
- With the screen off, the phone hands over points about once a minute. If Android closes the app,
  the last minute or so can be lost.
- Movement faster than 25 km/h is not counted, so cycling and driving are not supported.
- Only Android has been built. The iOS version is untested.

## Outdoor tests

Fill this in after testing the release version.

| Test | Goal | Result |
| --- | --- | --- |
| Phone and Android version | | |
| Walk 20 minutes with the screen off | Whole route visible afterwards | |
| Walk a route of known length | Distance within 5% | |
| Count 500 steps by hand during a walk, read the app 10 minutes later | Note the difference | |
| Force-stop the app during a walk, open it again | Walk can be resumed or finished | |
| Restart the phone | Saved walks are still there | |
| Delete one walk, then all walks | They are gone | |
