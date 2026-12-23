# Stage 3 plan: Social

Status: **approved on 2026-12-23** with Google sign-in and Supabase. All steps are written. Signing in
works on a phone; friends, sharing and the leaderboard still have to be tried with two people. Checked on 2026-12-23. The design is in [DESIGN.md](DESIGN.md).

The outdoor tests of Stage 1 are still open. A recording bug found there is fixed first. Shared
distances and leaderboards are only as good as the recording.

## What you will see

- The app keeps working **without an account**. Recording, history, steps and suggestions do not change.
- A new **Friends** tab. Signing in is needed only there.
- **Add a friend** with an invite code that you send yourself. There is no search by name, and AIBO does
  not read your contacts. Both people have to agree, and either can remove or block the other.
- **Share a walk** with friends, one walk at a time. Nothing is shared by itself. You see exactly what
  friends will see before you confirm, and you can stop sharing later.
- **This week:** a leaderboard with your friends by distance. You are on it only if you switch it on.
- **Delete account** in Settings removes everything on the server. Walks on the phone stay.

## What leaves the phone

| Data | When | Who sees it |
| --- | --- | --- |
| Display name and account ID | When you sign in | You and your friends |
| Email address, name and picture link from Google | When you sign in | Only the sign-in service. Never shown to friends. |
| Distance (to 100 m), time (to the minute), date and shortened route of a walk | Only when you share that walk | Your friends |
| Total distance of the week, to 100 m | Only with the leaderboard switched on | Your friends |
| Exact GPS points, times of day, steps, unshared walks | Never | Nobody |

**Start and end are hidden.** The phone cuts away everything within at least 200 m of the start and the
end (up to 450 m on one side), also where the route passes by again, before anything is sent. The hidden
circle is moved a little at random, but always the same way for the same place, so that its centre
cannot be worked out from several walks. If too little is left, only the numbers are shared.

## Decision 1: how people sign in

| | Google (recommended) | Code by email | No sign-in, invite codes only |
| --- | --- | --- | --- |
| For users | One tap, no password | Type an email address and a code | Nothing to do |
| New phone | Account comes back | Account comes back | Account and friends are lost |
| For you | Create a Google sign-in ID once | Needs an email service and your own domain. The built-in one only writes to your own team, 2 emails an hour. | Nothing |

## Decision 2: where the data is kept

| | Supabase (recommended) | Database added to the Vercel server |
| --- | --- | --- |
| Sign-in | Included | Has to be built or added |
| Who may read what | Rules inside the database, tested on their own | Checked in our own code for each request |
| Location | Mumbai is available | Depends on the database chosen |
| Cost | Free to start. A free project pauses after about a week with little use. The paid plan is about $25 a month (not confirmed on the official page). | Vercel's free plan is for non-commercial use only |

## Before anything else: a signing key of your own

The APKs so far are signed with the test key that comes with every Expo project. Anyone has that key and
could build a fake update of AIBO. Google sign-in also relies on the key. So AIBO needs its own key,
before other people use it.

Android refuses an update signed with a different key. **You have to uninstall AIBO once, and that
deletes the walks on the phone.** It is best done now, before the outdoor tests. You keep the key
file and its password. The repository is public, so they must never be in it. If they are lost,
nobody can update the app.

## Structure

```text
Friends screens --> SocialService (interface) --> Supabase
                       |
Share preview -------> hideEnds (plain TypeScript, no network)
```

Walks stay in SQLite on the phone. The server only gets copies of what was shared.

## Steps

Written: all.

1. Own signing key, new APK, install once from scratch.
2. Hiding start and end, tests first.
3. Database tables and access rules, with tests that a stranger, a former friend and a blocked person see nothing.
4. Sign in, display name, sign out, delete account.
5. Friends: invite, accept, remove, block.
6. Share a walk with preview, stop sharing, list of friends' walks.
7. Weekly leaderboard.
8. README, privacy text and a new APK. Then stop.

Steps 1 to 3 need no account. Step 4 needs yours.

## What you do by hand

1. Keep the signing key file and password in a safe place.
2. Create a free Supabase account and project in the Mumbai region.
3. Create the Google sign-in ID in Google Cloud and enter it in Supabase.
4. Test with a second person or a second phone.

Exact clicks follow when each step is reached. Nothing goes online before you agree.

## Limits

- Distances come from each person's phone, so a leaderboard can be cheated. That is acceptable among friends.
- Someone who knows you may still guess where you live from the rest of a route.
- Before a release on Google Play, apps with accounts also need a web page where people can ask for
  deletion, and a privacy policy. That is not part of this stage.
