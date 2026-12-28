# Typid

A free touch-typing school. It teaches where every key is and which finger presses it, checks that
you remember, and then gives practice for all of it: a course of 81 units, recall exercises on a
blank keyboard, a daily session with timed reviews, a typing test, practice modes, games and
statistics.

There is a second course at `/vim/`: Vim from zero, in 91 units with 135 commands. Every command is
practised in a box that behaves as Vim 9.1 does, comes back for review on its own days, and can be
looked up, tried and printed as a cheat sheet. It is kept apart from the typing course, which never
counts it. `docs/VIM.md` is its specification.

- No accounts, no ads, no tracking. Progress stays in the browser, with backup and restore.
- Optional syncing between a learner's devices, with a secret code in place of an account. The copy
  is encrypted in the browser, so the server cannot read it.
- A static site: the build writes plain files, and the pages make no requests to other sites. One
  small script (`worker/`) runs on the server, for syncing only.
- English. The course teaches QWERTY; Dvorak, Colemak, Colemak-DH and Workman work in the test
  and in practice.

## Run it

Needs Node.js 22.19 or newer.

```bash
npm install
npm run dev
```

Then open http://localhost:3000.

## Check it

```bash
npm test             # unit tests (Vitest)
npm run typecheck
npm run lint
npm run e2e          # end-to-end tests (Playwright): builds the site, then drives it in Chromium
```

The end-to-end tests need a browser once: `npx playwright install chromium`.

`npm run check` runs the first three, one after the other, and stops at the first that fails.

`.github/workflows/check.yml` tells GitHub to run all of them on every push and pull request. At the
moment GitHub does not start them, and the cause is not known. So a green page on GitHub is not to be
expected, and nothing there stops a mistake: `npm run deploy` tests by itself instead.

## Build and preview

```bash
npm run build        # writes out/ and stamps the service worker
npm start            # serves out/ at http://127.0.0.1:4173 as a plain static host would
npm run preview      # serves out/ at http://127.0.0.1:8787 as Cloudflare does
```

`npm run preview` applies the same redirects, 404 page and headers as the published site and runs
the sync service with a local database, so it is the one to use before publishing. The end-to-end
tests use it too.

## Publish

The site is published on Cloudflare Workers: static files, and the sync service under `/api/` with
a D1 database. Both fit Cloudflare's free plan.

- `wrangler.jsonc`: which folder is served, how unknown addresses are answered, and the database.
- `worker/` and `migrations/`: the sync service and its one table.
- `public/_headers`: the Content-Security-Policy and caching rules Cloudflare adds.
- `.env.production`: the site's public address, `NEXT_PUBLIC_SITE_URL`. The sitemap and
  robots.txt are built from it. Also `NEXT_PUBLIC_CONTACT_EMAIL`, the address that Report a mistake
  writes to. While it is empty, the site shows no such link.

Sign in once on the computer you publish from:

```bash
npx wrangler login
```

Once for a new Cloudflare account, make the database and put the `database_id` it prints into
`wrangler.jsonc`:

```bash
npx wrangler d1 create typid-sync
```

Then, each time you want to publish:

```bash
npm run deploy
```

It does five things, and stops at the first that goes wrong, so a failed test publishes nothing:

1. `npm run check`: the type check, the code rules and the unit tests. The end-to-end tests are not
   among them: run `npm run e2e` yourself before a larger change.
2. `npm run build`.
3. New migrations, if there are any, are applied to the database. Wrangler asks first. To stop there,
   press Ctrl+C: after a "no" the site would still be published, without the migration.
4. The site and the sync service are published.
5. `npm run check-live` looks at the published site: the start page, the site map, a lesson, a Vim
   page, an address that does not exist, the sync service, and whether the new version has arrived. It
   only reads, and tries again for about a minute.

When the last step finds something wrong, the new version is already published. It says what is wrong.
To go back to the version before:

```bash
npx wrangler rollback
```

That brings back the pages and the sync service. The database, with the learners' copies, stays as it
is. You can run `npm run check-live` by itself at any time.

When the site moves to its own domain, change the address in `.env.production` and publish
again. The build prints a warning if the address is still the placeholder.

### What the free plan allows

The pages are plain files: Cloudflare serves them without a limit. Syncing has two limits, and when
one is reached only syncing stands still. The pages, and everything stored in the learners'
browsers, go on as before.

- **Each day**, 100,000 requests to `/api/` and 100,000 rows written to the database. One sync takes
  about two of each, so this is enough for roughly 1,000 hours of practice a day by all syncing
  learners together. It starts anew at midnight UTC.
- **In all**, 500 MB in the database: room for about 10,000 learners with a hundred results each.
  `ROOM` in `worker/sync.ts` keeps a part of it for learners who already sync.

`wrangler.jsonc` limits how much one internet address can ask for. Someone who wants to use up a
day's requests on purpose can still do it. Against that help only a rate limiting rule for `/api/`,
which needs a domain of your own, or Cloudflare's paid plan.

To see how much room is used, and how many copies there are:

```bash
npx wrangler d1 execute typid-sync --remote --command "SELECT used, (SELECT COUNT(*) FROM copies WHERE size > 0) AS copies FROM room"
```

If the room is ever full of large copies that nobody uses, this deletes those used on one or two
days only. A learner's devices keep everything and store their copy again at the next sync:

```bash
npx wrangler d1 execute typid-sync --remote --command "DELETE FROM copies WHERE size > 300000 AND days < 3"
```

## Where things are

| Folder | What is in it |
|---|---|
| `docs/PLAN.md` | The product plan: what the site teaches and how. |
| `docs/VIM.md` | The same for the Vim course. |
| `src/engine/` | The typing engine and the learning rules. Pure TypeScript, fully unit-tested. |
| `src/content/` | Keys and fingers, layouts, the course, word lists, sentences, books, themes. |
| `src/features/` | One folder per feature: lessons, recall, today, test, practice, games, stats, settings. |
| `src/engine/vim/`, `src/content/vim/`, `src/features/vim/` | The Vim course: the engine, the lessons and commands, the pages. |
| `src/store/` | Settings, course progress, stored history, backup. |
| `src/features/sync/` | Syncing: the code, encryption, merging. Start with the note at the top of `round.ts`. |
| `worker/` | The sync service, the only code that runs on a server. |
| `src/app/` | The pages. |
| `e2e/` | End-to-end tests. |
| `scripts/` | Word-list and quote builders, the service-worker stamp, the static preview server, the look at the published site. |
| `data-src/` | The raw sources of the word lists and books, with their licences. |

`CLAUDE.md` holds the conventions the code follows.

## Sources

Word lists and book texts come from openly licensed and public-domain sources. Each one is listed
on the site's Credits page, which is built from `src/content/credits.ts`.
