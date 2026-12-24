# API

The app uses two interfaces. Neither needs a new server for phases 1 to 5.

## 1. Loop server (Vercel, online)

`POST https://aibo-server-five.vercel.app/api/loops`. Finds loops near a rounded place. Holds the secret routing key.
Input is checked, 4 requests per minute and address. Details: [ROUTING-API.md](ROUTING-API.md) and `server/`.

## 2. Supabase (online)

Supabase turns tables and functions into a REST interface. Every request carries the person's sign-in, and the access
rules in the database decide. The app reaches it only through the interfaces in `src/social/types.ts`.

### Exists today

| In the prompt | In AIBO |
| --- | --- |
| `POST /auth/login`, `/auth/logout` | Supabase Auth with a Google token |
| `GET`, `PATCH /users/me` | `profiles`, own row |
| Delete account | function `delete_account` |
| – | functions `create_invite`, `accept_invite`, `block_person` |
| `POST`, `GET`, `DELETE /activities` | `shared_walks`, own rows and those of friends |

### Planned

| In the prompt | In AIBO | Phase |
| --- | --- | --- |
| `POST /auth/register`, password reset | Supabase Auth with email | Later |
| `PATCH /activities/:id` | `shared_walks`: name, notes, visibility | 3 |
| `GET /users/:id`, search | function `find_people`: name or user name, never the email address | 4 |
| `POST /users/:id/follow` | `follows`, with function `answer_follow` | 4 |
| `GET /feed` | function `read_feed(before, limit)`: previews only, at most 50 | 4 |
| `POST /activities/:id/kudos`, `/comments` | `kudos`, `comments` | 4 |
| `POST`, `GET /routes` | `routes` | 5 |
| `GET /challenges`, `POST /challenges/:id/join` | `challenges`, function `join_challenge` | 5 |
| `GET /analytics/*` | **No request.** Calculated on the phone, also offline. | 5 |

## Rules for every new function

- Works only for signed-in people, and checks again in the database who may do it.
- Limits the length and range of every value.
- Returns lists in pages.
- Answers "not found" for things a person may not see, so nobody learns that they exist.
- Has tests as owner, friend, stranger, blocked person and without sign-in.
- Never returns the hidden start or end, an email address or a time of day.

The app shows one of a few clear problems: no connection, not allowed any more, or try again later.
