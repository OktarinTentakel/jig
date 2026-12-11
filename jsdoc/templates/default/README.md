jsdoc Template
==============

jig's copy of jsdoc's default template, adapted to document stylesheets. `make build-docs` renders it once per
implementation, as configured in `jsdoc.config.<implementation>.json`, into `docs/documentation/<implementation>/`,
which the site's reference page shows in a frame.



What jig Changes
----------------

- **Navigation:** `publish.js` (marked `// MOD`) gives every namespace in the navigation a class: modules (a name
  without `:`, like `Grid`) get `namespace-member`, their members (`Grid:grid-item`) get `namespace`, so the
  navigation groups mixins and functions under their module.
- **Mixin badge:** `tmpl/method.tmpl` puts a "mixin" badge in front of every doclet the `preprocessor-mixin` plugin
  marked, since jsdoc itself only knows functions.
- **Layout:** `tmpl/layout.tmpl` links the site's stylesheet (`../../assets/css/jsdoc.css`) and favicon, applies
  the theme the site stored (`jig.site.theme`) before the first paint, marks the current page in the navigation
  (`aria-current`), and writes no generation date, so regenerated references only change where their content does.
- **Static files:** prettify's scripts for code highlighting, `linenumber.js` for the source pages, and `jig.png`,
  the logo of the readme on the home page. The look is no part of the template: it comes from
  `docs/site/jsdoc.scss`, on the site's tokens, which `make build` compiles.
- **Data:** the template reads jsdoc's data through `@jsdoc/salty`, jsdoc's own database with the interface of the
  Taffy Database library, installed as a devDependency.



Plugins It Expects
------------------

The jsdoc configs load these, in this order:

- **`jsdoc/plugins/triple-slash`:** turns every run of `///` lines back into a doc block. jig writes its doc blocks
  as `///` lines, since SCSS and Stylus copy `/** … */` comments into uncompressed CSS.
- **`jsdoc/plugins/file-intro`:** shows a module's `@file` banner as the intro of its namespace page instead of a
  section below the readme. It drops the banner's `~TITLE~` from the raw text, so it comes before markdown.
- **`plugins/markdown`:** jsdoc's own, renders Markdown in descriptions and the readme.
- **`jsdoc/plugins/escape-at`:** keeps an escaped `\@` in examples (`\@include grid-item(6);`) from starting a tag.
- **`jsdoc/plugins/preprocessor-mixin`:** adds the `@preprocessormixin` tag, which marks a documented function as a
  Sass or Stylus mixin for the badge; jsdoc's own `@mixin` means something else and drops the parameter table.



Constraints
-----------

- **Location:** the references link the site's assets by relative paths, so they have to live two levels below
  `docs/`, as `docs/documentation/<implementation>/`.
- **Build order:** `make build-docs` renders the content, `make build` the stylesheet the references link; a fresh
  clone needs both (`make compile` runs them together).
