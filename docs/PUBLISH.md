# Publishing Typid

The site is published on Cloudflare Workers: static files, and the sync service under `/api/` with
a D1 database. Both fit Cloudflare's free plan.

- `wrangler.jsonc`: which folder is served, how unknown addresses are answered, and the database.
- `worker/` and `migrations/`: the sync service and its two tables, one for the copies and one
  that counts the room they take.
- `public/_headers`: the Content-Security-Policy and caching rules Cloudflare adds.
- `.env.production`: the site's public address, `NEXT_PUBLIC_SITE_URL`. The sitemap and
  robots.txt are built from it. Also `NEXT_PUBLIC_CONTACT_EMAIL`, the address that Report a mistake
  writes to, `NEXT_PUBLIC_TIP_PAGES`, the pages for tips, and `NEXT_PUBLIC_SOURCE_URL`, where the code
  is. While one of these is empty, the site does not speak of it.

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

On your own domain you can also turn off Network Error Logging, in the Cloudflare dashboard under
Network. While it is on, some browsers send Cloudflare a short report when a page of the site fails to
load. On a `workers.dev` address there is no such switch. Then change the section "The web server" of
the privacy page.

## What the free plan allows

The pages are plain files: Cloudflare serves them without a limit. Syncing has two limits, and when
one is reached only syncing stands still. The pages, and everything stored in the learners'
browsers, go on as before.

- **Each day**, 100,000 requests to `/api/` and 100,000 rows written to the database. One sync takes
  about two of each, so this is enough for roughly 1,000 hours of practice a day by all syncing
  learners together. It starts anew at midnight UTC.
- **In all**, 500 MB in the database: room for about 10,000 learners with a hundred results each.
  `ROOM` in `worker/sync.ts` keeps a part of it for learners who already sync.

`wrangler.jsonc` limits how much one internet address can ask for. That does not protect the daily
limit against many addresses at once. For that, add a rate limiting rule for `/api/`, which needs a
domain of your own, or use Cloudflare's paid plan.

To see how much room is used, and how many copies there are:

```bash
npx wrangler d1 execute typid-sync --remote --command "SELECT used, (SELECT COUNT(*) FROM copies WHERE size > 0) AS copies FROM room"
```

If the room is ever full of large copies that nobody uses, this deletes those used on one or two
days only. It cannot be undone. A learner's devices keep everything and store their copy again at the next sync:

```bash
npx wrangler d1 execute typid-sync --remote --command "DELETE FROM copies WHERE size > 50000 AND days < 3"
```

If that frees too little, look at what is there first, then choose other numbers for size and days:

```bash
npx wrangler d1 execute typid-sync --remote --command "SELECT days, COUNT(*) AS copies, SUM(size) AS used, MAX(size) AS largest FROM copies WHERE size > 0 GROUP BY days ORDER BY used DESC"
```

## Publish a copy of your own

You may: see `LICENSE` and `NOTICE.md`. Change these before the first `npm run deploy`:

1. `.env.production`: every line. `NEXT_PUBLIC_SITE_URL` is your address. On Cloudflare it is
   `https://<name>.<your-subdomain>.workers.dev`, where `<name>` is `name` in `wrangler.jsonc`. Put
   your own addresses in the other lines, or leave them empty: contact, tip pages, code. If you leave
   ours in, your visitors are sent to us.
2. `wrangler.jsonc`: `name`, and the `database_id` of your own database (see above). Keep the database
   name `typid-sync`: it is only a name inside your account, and scripts and tests use it.
3. `.github/FUNDING.yml`, if there is one: delete it, or put your own pages there. Put the address of
   your own project into `.github/ISSUE_TEMPLATE/config.yml`, `package.json`, `README.md` and
   `CONTRIBUTING.md`: `git grep JahongirmirzoDv` finds them. Leave the line in `LICENSE` as it is.
4. Read `src/features/guides/PrivacyPage.tsx`. It is a promise to your visitors. If you add statistics,
   use other hosting or keep copies for another time, change it first.
5. Please give your copy a name and an icon of its own, so that nobody takes it for this site.
   `git grep Typid` finds the name. In the header, on the certificate
   (`src/features/motivation/certificateCanvas.ts`) and in the preview picture it is written small, as
   `typid`. After a change to the name or to `src/app/icon.svg`, run
   `node scripts/make-brand-images.mjs` to draw the pictures again, and then `npm run check`.

## Before you try somebody else's change

The tests, the build and `npm install` run code from the branch you are on, and the computer you
publish from is signed in to Cloudflare and GitHub. So read a pull request in full on GitHub before you
check it out there, above all `package.json`, `package-lock.json`, `scripts/`, the config files and
the tests. Read `CLAUDE.md`, `AGENTS.md` and `.claude/` too: they tell a coding assistant what to do.
