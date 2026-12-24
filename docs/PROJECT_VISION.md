# Project vision

From the owner's master prompt of 2026-12-24. Strava is the benchmark; AIBO has its own name, code, icons and colours.

## What AIBO becomes

A fitness app for runners, cyclists, walkers, hikers and people who train in a gym. It records activities reliably,
turns them into understandable progress, and makes moving together more fun. People should want to open it every day.

## What it stands for

| Principle | What it means in the app |
| --- | --- |
| **The recording comes first** | It works without internet, without an account and with the screen off. Nothing else may put it at risk. |
| **Private until you decide** | Nothing is shared by itself. Start and end are hidden by default, and you see what others will see. |
| **Honest numbers** | Real data only. What is missing is shown as unknown, estimates are called estimates. |
| **Your own progress first** | Compare with yourself before comparing with others. |
| **Healthy motivation** | Streaks and challenges allow rest days. No reward for training more and more. |

## Look

Dark, with large numbers and one accent colour. The layout follows the screenshots the owner sent: large titles, dark
map, cards, pill buttons, a bar with five tabs. The word AIBO replaces the logo. Its O is a walked loop.
All colours are in `src/ui/theme.ts`, so the accent can be changed in one line.

AIBO's orange is lighter than Strava's on purpose, with black text on it, because the master prompt asks not to copy
the branding.

## What AIBO will not do

- Copy Strava's code, brand, texts or pictures, or use private interfaces.
- Show someone's live location in a public feed.
- Give medical advice, or call a route safe.
- Show made-up or sample data as real.
