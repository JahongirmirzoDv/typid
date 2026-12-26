/**
 * HTML snippets for the code-typing course and practice mode.
 * Every snippet was written for Typid; none is copied from another source.
 */

/**
 * HTML snippets to type, ordered from the fewest symbols to the most.
 * Indented with 2 spaces. See `./index.ts` for the rules every snippet keeps.
 */
export const htmlSnippets: readonly { title: string; code: string }[] = [
  {
    title: "Heading and paragraphs",
    code: `<main>
  <h1>Learn to type</h1>
  <p>Ten minutes a day is enough to build the habit.</p>
  <p>Keep your eyes on the screen and relax your hands.</p>
</main>`,
  },
  {
    title: "Question and answer",
    code: `<details>
  <summary>Which finger presses the B key?</summary>
  <p>Your <strong>left index finger</strong> reaches down for it.</p>
</details>`,
  },
  {
    title: "Bulleted list",
    code: `<ul>
  <li>Home row</li>
  <li>Top row</li>
  <li>Bottom row</li>
  <li>Number row</li>
</ul>`,
  },
  {
    title: "Figure with a caption",
    code: `<figure>
  <img
    src="/images/home-row.jpg"
    alt="Fingers resting on the home row"
    loading="lazy"
  >
  <figcaption>Each finger rests on its own key.</figcaption>
</figure>`,
  },
  {
    title: "Definition list",
    code: `<dl>
  <dt>WPM</dt>
  <dd>Words per minute, where one word is five characters.</dd>
  <dt>Accuracy</dt>
  <dd>The share of keys you pressed correctly.</dd>
</dl>`,
  },
  {
    title: "Link around an image",
    code: `<a href="/lessons/home-row">
  <img src="/images/keyboard.png" alt="A keyboard" width="320">
  <span>Start with the home row</span>
</a>`,
  },
  {
    title: "Page footer",
    code: `<footer>
  <p>&copy; 2026 Example School. All rights reserved.</p>
  <address>
    Questions? <a href="mailto:hello@example.com">Write to us</a>.
  </address>
</footer>`,
  },
  {
    title: "Body with a script",
    code: `<body>
  <div id="app"></div>
  <noscript>Please turn on JavaScript to use this page.</noscript>
  <script type="module" src="/assets/main.js"></script>
</body>`,
  },
  {
    title: "Card with a progress bar",
    code: `<section class="card">
  <h3 class="card-title">Daily goal</h3>
  <p class="card-body">Ten minutes of practice.</p>
  <progress value="6" max="10">6 of 10 minutes</progress>
</section>`,
  },
  {
    title: "Page skeleton",
    code: `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <title>My first page</title>
  </head>
  <body>
    <h1>Hello, world</h1>
  </body>
</html>`,
  },
  {
    title: "Radio buttons",
    code: `<fieldset>
  <legend>Test length</legend>
  <label>
    <input type="radio" name="seconds" value="30" checked>
    Half a minute
  </label>
  <label>
    <input type="radio" name="seconds" value="60">
    One minute
  </label>
</fieldset>`,
  },
  {
    title: "Dropdown",
    code: `<label for="layout">Keyboard layout</label>
<select id="layout" name="layout">
  <option value="qwerty" selected>QWERTY</option>
  <option value="dvorak">Dvorak</option>
  <option value="colemak">Colemak</option>
</select>`,
  },
  {
    title: "Article with a date",
    code: `<article>
  <header>
    <h2>Why posture matters</h2>
    <time datetime="2026-03-14">March 14, 2026</time>
  </header>
  <p>Sit up, drop your shoulders and keep your wrists level.</p>
  <footer>Written by <a href="/about">the editors</a></footer>
</article>`,
  },
  {
    title: "Responsive picture",
    code: `<picture>
  <source srcset="/img/hero-wide.avif" media="(min-width: 800px)">
  <source srcset="/img/hero.avif" type="image/avif">
  <img src="/img/hero.jpg" alt="Hands on a keyboard" width="800">
</picture>`,
  },
  {
    title: "Inline icon",
    code: `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
  <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" />
  <path d="M8 12l3 3 5-6" fill="none" stroke="currentColor" />
</svg>`,
  },
  {
    title: "Confirm dialog",
    code: `<dialog id="confirm" aria-labelledby="confirm-title">
  <h2 id="confirm-title">Reset your progress?</h2>
  <p>This cannot be undone.</p>
  <form method="dialog">
    <button value="cancel">Keep it</button>
    <button value="reset">Reset</button>
  </form>
</dialog>`,
  },
  {
    title: "Toolbar of buttons",
    code: `<div class="toolbar" role="toolbar" aria-label="Test options">
  <button data-mode="time" aria-pressed="true">Time</button>
  <button data-mode="words" aria-pressed="false">Words</button>
  <button data-mode="quote" aria-pressed="false">Quote</button>
</div>`,
  },
  {
    title: "Video with captions",
    code: `<video controls width="640" poster="/media/intro.jpg">
  <source src="/media/intro.webm" type="video/webm">
  <source src="/media/intro.mp4" type="video/mp4">
  <track kind="captions" src="/media/intro.vtt" srclang="en" default>
  <p>Your browser cannot play this video.</p>
</video>`,
  },
  {
    title: "Sign-up form",
    code: `<form action="/signup" method="post">
  <label for="email">Email</label>
  <input id="email" name="email" type="email" required>
  <label for="password">Password</label>
  <input id="password" name="password" type="password" minlength="8">
  <button type="submit">Create account</button>
</form>`,
  },
  {
    title: "Search with suggestions",
    code: `<form role="search" action="/search">
  <label for="q">Search lessons</label>
  <input id="q" name="q" type="search" list="topics" autocomplete="off">
  <datalist id="topics">
    <option value="home row"></option>
    <option value="numbers"></option>
  </datalist>
</form>`,
  },
  {
    title: "Head metadata",
    code: `<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="Free touch typing lessons.">
  <link rel="stylesheet" href="/styles/main.css">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <title>Typing lessons</title>
</head>`,
  },
  {
    title: "Navigation menu",
    code: `<nav aria-label="Main">
  <ul>
    <li><a href="/">Home</a></li>
    <li><a href="/learn">Learn</a></li>
    <li><a href="/practice">Practice</a></li>
    <li><a href="/stats" aria-current="page">Stats</a></li>
  </ul>
</nav>`,
  },
  {
    title: "Data table",
    code: `<table>
  <caption>Typing speed by week</caption>
  <thead>
    <tr><th scope="col">Week</th><th scope="col">WPM</th></tr>
  </thead>
  <tbody>
    <tr><td>1</td><td>18</td></tr>
    <tr><td>2</td><td>24</td></tr>
    <tr><td>3</td><td>31</td></tr>
  </tbody>
</table>`,
  },
];
