# siddharthkul.github.io

Personal website, built by GitHub Pages with Jekyll. There is nothing to install to write or publish.

## Write an article

Add a file to a `_posts` folder (create it for the first article) named `YYYY-MM-DD-the-address.md`:

```markdown
---
title: The title
description: One line for search results and link previews.
---

Text in Markdown.
```

Push it to `master` and it appears at `/writing/the-address/` and in the homepage list. Put images in `images/` and add them with `![What it shows](/images/name.jpg)`. A file dated in the future stays hidden until the site is next built after that date.

## Files

- `index.html` is the homepage, `script.js` its groovebox
- `_layouts` holds the page shell and the article page
- `logos` holds the company and school logos
- `style.css` holds all styling, including page transitions
- `v1`, `v2` and `v3` are older versions of the site

## Checks

Every pull request is checked for formatting (Prettier), mistakes (ESLint) and types (TypeScript, reading the plain JavaScript), and the site is built the way GitHub Pages builds it. To run the first three yourself, with Node 22 or later:

```sh
npm install
npm run check
npm run format # fixes the formatting
```

These tools are only for checking. Nothing from them ends up on the site.
