---
title: How this site works
description: Plain HTML and CSS, Markdown for writing, and no build step.
---

This site is a handful of files in a [GitHub repository](https://github.com/siddharthkul/siddharthkul.github.io). There is no framework and nothing to install. GitHub turns the files into pages each time something is pushed.

## Writing

Each article is one Markdown file in a folder called `_posts`. The file name holds the date and the address, and the first few lines hold the title.

```markdown
---
title: How this site works
description: One line for search results and link previews.
---

The article starts here.
```

Saving that file is all it takes. The page appears at its own address and the homepage list picks it up.

## Moving between pages

Click a title on the homepage and it grows into the heading of the article. Go back and it returns to its place in the list. The browser does this itself, using view transitions, and it takes one rule to switch on.

```css
@view-transition { navigation: auto }
```

The two titles share a name, so the browser knows they are the same thing and moves one into the other. A browser without support for this shows the next page straight away, and so does any device set to reduce motion.
