# Taking part

Thank you for looking at Typid. One person looks after it, so small changes are easiest to take. For
something bigger, open an issue first and ask.

**Start:** follow "Run it" in the [README](README.md). Before you open a pull request, run
`npm run check`. If you changed a page or syncing, run `npm run e2e` too. It takes several minutes.

## Rules

- **Your own work.** Write everything yourself, or take it from a source with an open licence and name
  it in `src/content/credits.ts`. Please do not copy code, word lists, quotes or themes from Monkeytype
  (GPL), Keybr (AGPL) or other typing sites.
- **Ids stay.** Never rename or reuse the id of a unit, a command, a badge or a setting. Learners'
  progress is stored under it.
- **Privacy.** The site sends nothing to other sites: no statistics, no typefaces or scripts from
  elsewhere. If your change stores or sends something new, change the privacy page with it.
- **Tests first** for `src/engine/` and the logic in `src/content/`.
- **Real Vim decides** in the Vim course. Ask it: `node scripts/vim-judge.mjs 'one ▮two' 'dw'`.
- **Words for a twelve-year-old:** short, plain, friendly sentences.

[CLAUDE.md](CLAUDE.md) has the other conventions, for people and for coding assistants. You may use an
assistant, but read and understand what you send.

Be kind. Children and teachers read here too. Rude messages are removed.

What you send in is published under the MIT licence, like the rest.
