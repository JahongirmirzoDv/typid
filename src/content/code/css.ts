/**
 * CSS snippets for the code-typing course and practice mode.
 * Every snippet was written for Typid; none is copied from another source.
 */

/**
 * CSS snippets to type, ordered from the fewest symbols to the most.
 * Indented with 2 spaces. See `./index.ts` for the rules every snippet keeps.
 */
export const cssSnippets: readonly { title: string; code: string }[] = [
  {
    title: "Flex row",
    code: `.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}`,
  },
  {
    title: "Main heading",
    code: `h1 {
  font-size: 2rem;
  font-weight: 700;
  margin-bottom: 1rem;
  text-align: center;
}`,
  },
  {
    title: "Link states",
    code: `a {
  color: royalblue;
  text-decoration: none;
}
a:hover,
a:focus-visible {
  text-decoration: underline;
}`,
  },
  {
    title: "Centred hero",
    code: `.hero {
  display: grid;
  place-items: center;
  min-height: 100vh;
  padding: 2rem;
  text-align: center;
}`,
  },
  {
    title: "Image thumbnail",
    code: `.thumbnail {
  aspect-ratio: 16 / 9;
  width: 100%;
  object-fit: cover;
  border-radius: 12px;
}`,
  },
  {
    title: "Page defaults",
    code: `body {
  margin: 0;
  font-family: system-ui, sans-serif;
  line-height: 1.5;
  color: #222;
}`,
  },
  {
    title: "Button",
    code: `.button {
  padding: 0.5rem 1rem;
  border: none;
  border-radius: 6px;
  background: #2563eb;
  color: white;
  cursor: pointer;
}`,
  },
  {
    title: "Responsive grid",
    code: `.gallery {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 16px;
  padding: 16px;
}`,
  },
  {
    title: "Reduced motion",
    code: `@media (prefers-reduced-motion: reduce) {
  .caret {
    animation: none;
  }
  .card,
  .button {
    transition: none;
  }
}`,
  },
  {
    title: "Media query",
    code: `.sidebar {
  width: 280px;
}
@media (max-width: 768px) {
  .sidebar {
    width: 100%;
    order: 2;
  }
}`,
  },
  {
    title: "Blinking caret",
    code: `@keyframes blink {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0;
  }
}
.caret {
  animation: blink 1s step-end infinite;
}`,
  },
  {
    title: "Hover transition",
    code: `.card {
  transition: transform 150ms ease, box-shadow 150ms ease;
}
.card:hover {
  transform: translateY(-2px);
  box-shadow: 0 8px 24px rgb(0 0 0 / 0.12);
}`,
  },
  {
    title: "Container query",
    code: `.panel {
  container-type: inline-size;
}
@container (min-width: 480px) {
  .panel .stats {
    display: grid;
    grid-template-columns: 1fr 1fr;
  }
}`,
  },
  {
    title: "Fluid heading size",
    code: `h1 {
  font-size: clamp(1.75rem, 4vw + 1rem, 3.5rem);
  line-height: 1.1;
  letter-spacing: -0.02em;
  text-wrap: balance;
}`,
  },
  {
    title: "Striped table",
    code: `table {
  width: 100%;
  border-collapse: collapse;
}
th,
td {
  padding: 8px 12px;
  text-align: left;
}
tr:nth-child(even) {
  background: #f1f5f9;
}`,
  },
  {
    title: "Nested rules",
    code: `.menu {
  list-style: none;
  padding: 0;
  & > li {
    display: inline-block;
  }
  & a:hover {
    color: var(--accent);
  }
}`,
  },
  {
    title: "Sticky header",
    code: `.site-header {
  position: sticky;
  top: 0;
  z-index: 10;
  backdrop-filter: blur(8px);
  background: rgb(255 255 255 / 0.8);
  border-bottom: 1px solid #e5e7eb;
}`,
  },
  {
    title: "Dark colour scheme",
    code: `@media (prefers-color-scheme: dark) {
  :root {
    --bg: #0f172a;
    --text: #e2e8f0;
  }
  img {
    filter: brightness(0.9);
  }
}`,
  },
  {
    title: "Generated content",
    code: `blockquote::before {
  content: "\\201C";
  font-size: 3em;
  color: #94a3b8;
}
li:not(:last-child)::after {
  content: ", ";
}`,
  },
  {
    title: "Gradient banner",
    code: `.banner {
  background: linear-gradient(135deg, #6366f1 0%, #ec4899 100%);
  color: #fff;
  padding: clamp(1rem, 5vw, 3rem);
  text-shadow: 0 1px 2px rgb(0 0 0 / 0.3);
}`,
  },
  {
    title: "Attribute and has selectors",
    code: `a[href^="http"]::after {
  content: " (external)";
  font-size: 0.8em;
}
.field:has(input:invalid) > label {
  color: #dc2626;
}`,
  },
  {
    title: "Text inputs and focus",
    code: `input[type="text"],
input[type="email"] {
  padding: 0.5rem 0.75rem;
  border: 1px solid #cbd5e1;
  border-radius: 4px;
}
input:focus {
  outline: 2px solid #3b82f6;
  outline-offset: 2px;
}`,
  },
  {
    title: "Web font",
    code: `@font-face {
  font-family: "Reading Mono";
  src: url("/fonts/reading-mono.woff2") format("woff2");
  font-weight: 400 700;
  font-display: swap;
}
code {
  font-family: "Reading Mono", ui-monospace, monospace;
}`,
  },
  {
    title: "Custom properties",
    code: `:root {
  --bg: #fafafa;
  --text: #1f2937;
  --accent: #e11d48;
  --radius: 8px;
}
.card {
  background: var(--bg);
  color: var(--text);
  border-radius: var(--radius);
}`,
  },
];
