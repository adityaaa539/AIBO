# Phase 3 plan: Core product

Status: **approved with all recommendations on 2026-12-24. Steps 1 to 5 (0.9.0) are built.** Steps 6 to 11 (0.10.0) wait for the
owner's approval after trying 0.9.0. It follows [DEVELOPMENT_ROADMAP.md](DEVELOPMENT_ROADMAP.md).

What became different in 0.9.0:

- The backup is a text file, not a copy of the database. So every value is checked before anything is saved, and a foreign
  file is never opened as a database. It is larger than planned: about 0.15 MB for each hour, measured.
- Android does not tell the app whether a file was really saved. AIBO asks, and only then stops reminding.
- The reminder looks at activities that are in no backup for two weeks, not at the age of the last backup.
- From 20 km on, splits are 5 km long instead of 1 km.

It becomes two versions, with a stop and your approval in between:

| Version | About | Online changes |
| --- | --- | --- |
| **0.9.0** | A better page for each activity, and a backup you can restore | None |
| **0.10.0** | Photos, names for friends, profile picture, sending later when offline | One SQL file, which also creates private storage for pictures |

## What you will see

**0.9.0, all on your phone**

- **Name and notes** for each activity. Without a name it stays "Morning walk".
- **Splits:** the time for each kilometre, with the fastest one marked.
- **Charts** for pace (speed for rides) and height along the way. Slide a finger over them to read the values and to see
  the place on the map.
- **Backup file:** save everything in one file, for example in your Google Drive, and restore it on a new phone.

**0.10.0**

- **Photos:** up to 4 for each activity.
- **Friends see the name and the photos you choose.** The preview before sharing shows exactly what they get.
- **Profile picture**, if you want one. AIBO does not take over the one from Google.
- **Without internet:** sharing and "Stop sharing" are remembered and sent when you next open the app online. Until then
  the app says clearly what friends still see.

## What I found while planning

| Finding | How sure | What follows |
| --- | --- | --- |
| Splits work well: at a steady speed they were off by at most about 2% in 95 of 100 cases. | Simulated, 2 to 4 m of GPS error | Show splits to the second |
| A detailed pace chart would show things that never happened. Over 30 seconds, a steady walk seems up to 29% faster or slower. Over 2 minutes it is up to 9%. | Simulated | Charts show averages of 2 minutes, for rides 1 minute (3%). The page says so. |
| A GPX file is not a full backup. It lacks the circles that hide your home and the link to what you shared. After restoring from it, **new circles would be drawn, and comparing old and new shared routes could give your home away.** | Read in our code | The backup is a file of its own with everything. GPX stays for other apps. |
| The automatic name contains the time of day ("Morning walk"), which friends must not learn. | Read in our code | Friends only see a name that you typed |
| One hour of recording needs about 90 kB. | Measured | A backup of 100 hours has about 9 MB |
| Supabase leaves pictures behind when only the database entries are deleted ([documentation](https://supabase.com/docs/guides/storage/management/delete-objects)). | Documented | The app deletes the pictures first, then the activity or account. If that fails, it says so and stops. |
| A link to a private picture works for anyone until it expires. A request with your sign-in is checked every time ([documentation](https://supabase.com/docs/guides/storage/serving/downloads)). | Documented | No links. Someone you remove or block cannot load the pictures any more. |
| Expo's photo library adds permissions for camera and microphone. Choosing pictures needs neither. | Read in its code, version 58 | Both are blocked. You choose from the gallery with Android's own window, and AIBO only gets those pictures. |

## Decisions

| # | Question | Recommendation |
| --- | --- | --- |
| 1 | What do friends get to see of the new things? | **Your typed name and the photos you choose. Notes always stay on your phone.** |
| 2 | How should the backup work? | **A file that you save yourself**, see below |
| 3 | Build both versions in one go? | **No. First 0.9.0**, which needs nothing online. You try it, then 0.10.0 follows. |

### The three ways to back up

| Way | Good | Bad |
| --- | --- | --- |
| **A. A file you save** (recommended) | Certain, works without an account, you decide where it is. AIBO reminds you on the You tab when the last one is old. | You have to do it yourself. The file is not encrypted. |
| B. Android's own backup to your Google account | Automatic and free, [encrypted with your screen lock from Android 9](https://developer.android.com/identity/data/autobackup) | At most 25 MB, about 280 hours. Google writes that it "might never" run on some phones, and Android closes the app for it, so it must be tested that this never hits a recording. |
| C. AIBO's server | Automatic, also for switching phones | Your exact routes with your home would be on a server. The free plan has no backups of its own and pauses. |

B can be added later on top of A. I advise against C.

## Steps

Each step starts with failing tests and ends with a commit.

**0.9.0**

1. **Name and notes:** phone database version 5. Also in lists and in the GPX file. Name up to 60 characters, notes up to 1,000.
2. **Splits** from the same distance calculation as today. The last, shorter part is marked as such.
3. **Charts** for pace or speed and height, with breaks at pauses. Height is shown from the start point, for example "+25 m",
   because the phone does not give a reliable height above sea level. Without good heights there is no height chart.
4. **Backup and restore.** Restoring adds what is missing and never overwrites or doubles an activity. A damaged or
   foreign file changes nothing.
5. Documents and AIBO 0.9.0. **Then stop.**

**0.10.0, after your approval**

6. **Database and private storage** with access rules, tested as owner, friend, stranger, blocked person and without sign-in.
7. **Photos on the phone**, made smaller (longest side 1,600 pixels) and written anew. This drops the hidden information
   in the file, such as place and time.
8. **Share name and photos**, with preview. Changing the name later also changes it for friends.
9. **Profile picture.**
10. **Send later**, including "Stop sharing" for an activity that was already deleted on the phone.
11. Documents and AIBO 0.10.0. **Then stop.**

## Done means

- Distances, times and climbs of existing activities are exactly as before.
- The splits together give the total time and distance.
- A steady walk in the simulation never looks more than 15% faster or slower in the chart.
- A backup restored into an empty app gives the same activities, names, notes, steps, circles and links to shared activities.
  Restoring it twice changes nothing.
- A picture that still contains place or camera information is never sent. A test checks the finished file for it.
- Strangers, blocked and former friends cannot load a picture, also not with its address.
- Deleting an activity or the account leaves no picture behind. If the connection breaks, the app says what is left.
- Version 0.8.0 keeps working with the changed database.

## What you do by hand

1. For 0.9.0: install it, save a backup, and look at the charts of a real walk.
2. For 0.10.0: run one SQL file, install the app, and try photos with a second person.
3. Still open from phase 2: the outdoor test. **Splits and charts can only be as good as the distance.**

## Privacy

- **The backup file contains everything, also where you live.** The app says so before saving. Keep it where only you
  have access, and never send it to anyone, not even to me.
- A photo can show your house or street sign. Nothing technical can prevent that, so the preview reminds you.
- Pictures are stored in Mumbai like the rest of what you share, and only what you share is sent.
- The free plan has [1 GB for files](https://supabase.com/pricing). With about 0.4 MB for each picture (my estimate) that is
  roughly 2,500. The database limits how many one person can store.

## Not in this phase

- **Followers, likes and comments:** phase 4. So visibility stays as it is: shared with friends or not.
- **Taking a photo inside AIBO.** It would need the camera permission. Use the camera app, then choose the picture.
- **Photos in the backup file.** They are copies of pictures in your gallery and would make the file many times larger.
- **Opening GPX files from other apps.** Many lack the accuracy of each point, which the distance calculation needs. Worth
  an own step later.
- **Sending while the app is closed.** It happens when you open AIBO.
- **Best times, goals, calories:** phase 5.
