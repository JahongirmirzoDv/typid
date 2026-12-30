# Typid

![Typid. Free touch-typing lessons.](src/app/opengraph-image.png)

**Try it: https://typid.typid.workers.dev** It is free, and there is nothing to sign up for.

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
- A static site: the build writes plain files, and the pages load nothing from other sites. One
  small script (`worker/`) runs on the server, for syncing only.
- English. The course teaches QWERTY; Dvorak, Colemak, Colemak-DH and Workman work in the test
  and in practice.

## Run it

Needs Node.js 26, the version in `.node-version`. 24.15 or newer 24, and 22.22.2 or newer 22, should
work too.

```bash
git clone https://github.com/JahongirmirzoDv/typid.git
cd typid
npm install
npm run dev
```

Then open http://localhost:3000. The warnings npm prints about `eslint` versions do no harm.

## Check it

```bash
npm test             # unit tests (Vitest)
npm run typecheck
npm run lint
npm run e2e          # end-to-end tests (Playwright): builds the site, then drives it in Chromium
```

The end-to-end tests need a browser once: `npx playwright install chromium`, and on Linux
`npx playwright install --with-deps chromium`. They use port 8787, so close `npm run preview` first. To
test a server that already runs, give its address:
`E2E_BASE_URL=http://127.0.0.1:8787 npm run e2e`.

`npm run check` runs the first three, one after the other, and stops at the first that fails.

The same checks are set up for GitHub in `.github/workflows/check.yml`, for every push to `main` and
every pull request. Please run them yourself before you open a pull request.

## Build and preview

Build first. The other two serve what the build wrote.

```bash
npm run build        # writes out/ and stamps the service worker
npm start            # serves out/ at http://127.0.0.1:4173 as a plain static host would
npm run preview      # serves out/ at http://127.0.0.1:8787 as Cloudflare does
```

The build fetches the typefaces from Google Fonts, so it needs the internet. The finished site serves
them itself and loads nothing from other sites.

`npm run preview` applies the same redirects, 404 page and headers as the published site and runs
the sync service with a local database, so it is the one to use before publishing. The end-to-end
tests use it too.

## Where things are

| Folder | What is in it |
|---|---|
| `docs/PLAN.md` | The product plan: what the site teaches and how. |
| `docs/VIM.md` | The same for the Vim course. |
| `docs/PUBLISH.md` | How the site is published, and what to change for a copy of your own. |
| `src/engine/` | The typing engine and the learning rules. Pure TypeScript, fully unit-tested. |
| `src/content/` | Keys and fingers, layouts, the course, word lists, sentences, books, themes. |
| `src/features/` | One folder per feature: lessons, recall, today, test, practice, games, stats, settings. |
| `src/engine/vim/`, `src/content/vim/`, `src/features/vim/` | The Vim course: the engine, the lessons and commands, the pages. |
| `src/store/` | Settings, course progress, stored history, backup. |
| `src/features/sync/` | Syncing: the code, encryption, merging. Start with the note at the top of `round.ts`. |
| `worker/` | The sync service, the only code that runs on a server. |
| `src/app/` | The pages. |
| `e2e/` | End-to-end tests. |
| `scripts/` | Word-list and quote builders, the service-worker stamp, the static preview server, the look at the published site, the licence texts. |
| `data-src/` | The raw sources of the word lists and books, with their licences, and licence texts. |

`CLAUDE.md` holds the conventions the code follows.

## Publish

The site runs on Cloudflare's free plan. [docs/PUBLISH.md](docs/PUBLISH.md) says how to publish it, how
to go back to the version before, and what to change for a copy of your own.

## Help, and take part

- Something is wrong? [Open an issue](https://github.com/JahongirmirzoDv/typid/issues/new/choose).
- A security problem? Please do not open an issue. See [SECURITY.md](SECURITY.md).
- You want to change something? See [CONTRIBUTING.md](CONTRIBUTING.md).
- You want to say thank you? See the [support page](https://typid.typid.workers.dev/support/).

## Licence

The code and the lessons are under the MIT licence: see [LICENSE](LICENSE). The word lists (CC BY 3.0)
and the book texts (public domain; the raw files under the Project Gutenberg License) are not.
[NOTICE.md](NOTICE.md) says which files those are and what to do when you pass them on. The site's
Credits page lists every source. It is built from `src/content/credits.ts` and, for the icons and the
software, `src/features/guides/software.ts`.
