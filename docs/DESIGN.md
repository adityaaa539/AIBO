# Design

## What and why
An app for morning and evening walks and jogs. It records steps and the route, draws the route on a map (like Strava), and later suggests good loops to walk. I am a solo builder. I want real people to use it, and I want to add features later without rewrites.

## Stages (build one at a time)
1. **Track:** start, pause, resume and stop a walk; live route on a map; distance, time, pace, steps; saved history with a map for each walk.
2. **Suggest:** map-based loop suggestions from my current location.
3. **Social:** accounts, friends, sharing, leaderboards.
4. **Smart:** goals and AI weekly summaries.

## Not in scope now
No backend, login, social features or AI in Stages 1 and 2. No iOS testing yet, but avoid needless Android-only code outside the step and permission layers.

## Choices
- React Native with Expo and TypeScript, using a development build (Expo Go is not enough).
- Map: `@maplibre/maplibre-react-native` with an OpenStreetMap-based tile style. Check the tile provider's usage terms and show attribution.
- Location: `expo-location` with `expo-task-manager`, using an Android foreground service with a visible notification so recording continues with the screen off. Ask for the fewest permissions that work.
- Steps: `react-native-health-connect`, read access to Steps only, totalled over the walk's time window. First check that my phone has an app or system source writing steps to Health Connect. If it has none or data is late, show this clearly, never a made-up number. A live foreground pedometer may be used only as a labelled estimate.
- Storage: SQLite on the phone (`expo-sqlite`).

## Development setup
- Laptop: Windows, with Node.js (LTS), Git, JDK 17 and Android Studio (Android SDK, Build-Tools, Platform-Tools). `ANDROID_HOME` and `JAVA_HOME` are set.
- Device: a real Android phone with USB debugging on. No emulator, because walking has to be tested outdoors.
- Build locally with `npx expo run:android --device`, not cloud builds.
- Before coding, check this setup (`node -v`, `java -version`, `adb devices`) and confirm which Android SDK version the current Expo release needs. Tell me what to fix.

## Structure that allows change
Keep these behind small interfaces so each can be replaced: `LocationRecorder`, `StepSource`, `WalkRepository`, `RouteSuggester`, `MapView` wrapper. Screens must not call libraries directly.

Store every raw GPS point (time, latitude, longitude, accuracy) and compute filtered distance from them, so the filtering can be improved later on old walks. Use database migrations from the first version.

## Accuracy rules (tunable constants with unit tests)
- Ignore points with poor accuracy (start with worse than 25 m).
- Ignore impossible jumps (start with faster than 25 km/h).
- Do not add distance while standing still (GPS drift) or while paused.
- A walk must survive the app being backgrounded; recover an unfinished walk after a restart.

## Stage 2: map-based suggestions
- Use the openrouteservice directions API, `foot-walking` profile, with its `round_trip` option (target length, points, seed). Generate several loops from different seeds.
- Try its `green` and `quiet` weightings. Confirm the exact request format against the live API first, since documentation examples differ.
- User picks distance and Morning or Evening. Morning favours green and quiet ways. Evening favours lit streets where OpenStreetMap has that data, and avoids isolated green areas.
- Show up to 3 loops with the reasons for each. Where lighting or other data is missing, say "unknown". Never call a route "safe".
- All of this sits behind `RouteSuggester`, so I can later swap in rankings from users' walks.
- No API key in the repo. A key inside an app can be extracted, so plan a small server proxy before any public release.

## Privacy
Location data stays on the phone in Stages 1 and 2, except the start point sent to the routing service when I ask for a suggestion (tell the user this). Let users delete a walk or all data. Before any sharing feature, hide the start and end areas by default.

