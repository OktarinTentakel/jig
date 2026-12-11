![jig](jig.png)



jig
===
by Sebastian Schlapkohl

> A "foundationish" grid solution for SCSS and Stylus with native CSS grid and sane defaults and helpers for
> responsive websites.

![NPM - no peer dependencies](https://img.shields.io/badge/NPM-no%20peer%20dependencies-blue)
![Dart Sass - SCSS Mixins](https://img.shields.io/badge/Dart%20Sass-SCSS%20Mixins-blue)
![Legacy SCSS - LibSass Syntax](https://img.shields.io/badge/Legacy%20SCSS-LibSass%20Syntax-blue)
![Stylus - Mixins and Plugin](https://img.shields.io/badge/Stylus-Mixins%20and%20Plugin-blue)
![AVA - Parity Tests](https://img.shields.io/badge/AVA-Parity%20Tests-brightgreen)
![Examples - Every Implementation Side by Side](https://img.shields.io/badge/Examples-Every%20Implementation%20Side%20by%20Side-brightgreen)
![GitHub Pages - Site and Reference](https://img.shields.io/badge/GitHub%20Pages-Site%20and%20Reference-yellow)



What is This?
-------------

Browsers have long moved on from table and float layouts, moved past flex layouts and finally arrived at native grids.
Native grids finally offer most tools frontend had to hack together using things and principles, that were not built
with that usage in mind, making the definition of the viewport and single components in the ways design has thought
about this topic since the beginning of time, additionally offering flexibility and auto-layouting features on top.

But this development does not mean, that the classic grid is dead. No need to fix it, if it ain't broke.
The classic (12-)column grid, popularized by Bootstrap and Foundation, is still a very helpful and common way of
thinking about layouts and enabling communication between design and development with a common set of rules and syntax
like "columns", "gutters" and "breakpoints". These principles will not go away so soon, since they are just too
practical to ignore on a day-to-day basis. Surely you can define layouts purely component based, with container queries
and can build everything fluidly according to viewport dimensions, but these are concepts, that may be a little too
esoteric for the bread-and-butter, run-off-the-mill website you have to build with your colleagues in the next few
weeks.

jig tries to bring you the best of both worlds. Offering a layout and definition framework with mixins to build a
classic grid, while also using simple native CSS grids to build this grid, offering all the flexibility to change stuff
individually on top, for free.

Doing this, jig strongly aligns with known solutions like Foundation (especially the XY-Grid) in terms of mixin
structure and layout definition. So, the jump from Foundation's (or Bootstrap's) semantic mixins to jig should be a
short one. So, you'll find familiar-sounding mixins like `grid-container`, `grid-item` and `breakpoint`.

Additionally, jig offers helpers and best-practices to better work with responsive layouts, like responsive spacing
values for example.

So, the TL;DR is: jig is a lightweight, mixin-based grid framework for SCSS and Stylus, that uses native CSS grid.



What's on Offer
---------------

- **One central config** for breakpoints, columns, gutters, spacings and content widths, every key optional.
- **Grid mixins:** containers with any number of columns, items by span, start and end, over rows if needed, aligned
  inside their cells.
- **Breakpoint mixins:** named breakpoints with `up`, `down` and `only` ranges, print included, values for every
  breakpoint in one call, and overrides that win at all of them.
- **Content holders** that keep to a min and max width, with a padding per breakpoint.
- **Spacing helpers** for named offsets that grow with the viewport.
- **CSS vars, opt-in:** jig's responsive values as CSS vars, defined once, followed by the browser.
- **Four ways to use it:** SCSS (Dart Sass), legacy SCSS (LibSass syntax), Stylus, and Stylus with an optional
  plugin; the same names, defaults, errors and output in each, checked by tests that compile the same snippets
  everywhere and compare the CSS.



Where Can I See It?
-------------------

On the site: <https://oktarintentakel.github.io/jig/>

- **The intro** gives the overview and a getting-started setup.
- **The examples page** renders every example in every implementation, with SCSS/Stylus variables and with CSS vars,
  in a frame you can resize to any width; switching keeps the example in view in place, so differences jump out.
- **The reference** documents every mixin and function, for SCSS, legacy SCSS and Stylus.



What Does jig Need?
-------------------

- **A preprocessor:** Dart Sass for SCSS, Stylus for Stylus. Legacy SCSS keeps the LibSass syntax for older
  toolchains; compiled with Dart Sass, it needs some deprecations silenced (see Legacy SCSS).
- **jig's sources in the load paths:** the installed package's `source/scss`, `source/scss-legacy` or
  `source/stylus`, so `@use 'jig'`, `@import 'jig'` and `@require 'jig'` find it (see How Do I Include and Use This?).
- **`box-sizing: border-box`** on the elements jig lays out: `content-holder()` counts its padding into the widths it
  sets.
- **Browsers with CSS grid:** the output keeps to a conservative baseline on purpose (see Browser Baseline).
- **In Stylus, a breakpoint for "auto" values:** `set-auto-breakpoint()` right before the block, or the optional
  plugin (see Stylus and Auto Breakpoints).



How Do I Install This?
----------------------

Install from the GitHub repository, pinned to a release tag:

```bash
npm install oktarintentakel/jig#v2.0.0-beta5
```

npm installs it under its package name, `node_modules/@oktarintentakel/jig/`. Yarn and pnpm take the same specifier.


### Using an Alias Location

In many cases (especially when installing directly from the GitHub repository) it makes sense to define an
installation alias, to choose the folder inside `node_modules` yourself:

```bash
npm install my-alias-location@oktarintentakel/jig#v2.0.0-beta5
```

or in `package.json`

```json
{
	"dependencies" : {
		"my-alias-location" : "oktarintentakel/jig#v2.0.0-beta5"
	}
}
```

The load paths below then start at `node_modules/my-alias-location/` instead.


### @client Package Separation

It may be a good idea, to generally split node and client packages up. Why? Client packages are delivered directly to
the client and are executed and interpreted on the user's machine. So, these packages have a different set of rules
applying to them. For example: it is not really clever to give client packages an approximate version, like a normal
node dependency using `^` or `~`, because every minor change in a client package may affect all receiving clients
after a reevaluation of npm versions. This is a nightmare, because this means, that, at undetermined points in time, all
cross-browser testing you did may be invalid and since you are not seeing everything while developing all the time, your
app may fall apart on certain devices, without you knowing.

Another problem is sharing of packages between dev/build/hosting and frontend/client. Let's say both use lodash or q
promises: both have to agree on the exact same version, that should not be changed frequently because of the
aforementioned problems. That is very unpractical for both usages and each should be able to use the version fitting
its purpose, since they are used for different things on very different machines, even if it is the same package under
the hood.

So I generally propose separating all npm packages, that are delivered to the client directly in any way into a specific
`@client` package in `node_modules` using fixed versioning for these (I originally got the idea when I transitioned
from bower to npm, reading the bower team's [ideas](https://bower.io/blog/2017/how-to-migrate-away-from-bower/) about
this).

So, I propose to generally use an alias location for client packages, such as this:

```json
{
	"dependencies" : {
		"@client/jig" : "oktarintentakel/jig#v2.0.0-beta5"
	}
}
```


### GitHub Packages

Releases are also published to GitHub Packages as `@oktarintentakel/jig`. GitHub requires a token for that registry
even for public packages, which is why the repository URL above is the easier way. If you want it anyway, tell npm
where `@oktarintentakel` lives and how to authenticate, in an `.npmrc` (in your home folder or next to your
`package.json`), following GitHub's
[documentation](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-npm-registry#installing-a-package):

```ini
@oktarintentakel:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=TOKEN
```

Then `npm install @oktarintentakel/jig@2.0.0-beta5` works as usual.



How Do I Include and Use This?
------------------------------

Add the folder of your preprocessor to its load paths, so jig can be imported by its name:

- **SCSS:** `node_modules/@oktarintentakel/jig/source/scss`, e.g. `loadPaths` in Dart Sass' JS API or
  `--load-path` on the command line.
- **Legacy SCSS:** `node_modules/@oktarintentakel/jig/source/scss-legacy`, the same way.
- **Stylus:** `node_modules/@oktarintentakel/jig/source/stylus`, e.g. `.set('paths', […])` in Stylus' JS API or
  `--include` on the command line.


### SCSS (Dart Sass)

```scss
@use 'jig' as * with ($JIG_CONFIG : (
	'breakpoints' : (
		'small' : 0,
		'medium' : 768px,
		'large' : 1280px
	)
));



.teasers {
	@include content-holder($centered:true);
	@include grid-container();

	> .teaser {
		@include grid-item(12);

		@include breakpoint(medium){
			@include grid-item(6);
		}

		@include breakpoint(large){
			@include grid-item(4);
		}
	}
}
```

or (if you want to have more control about what to include) the modules one by one, the config going to `globals`
first, which every other module reads:

```scss
@use 'jig/globals' with ($JIG_CONFIG : $MY_CONFIG);
// optional from here on, in this order of dependency
@use 'jig/util';
@use 'jig/breakpoints';
@use 'jig/vars';
@use 'jig/grid';
@use 'jig/content';
@use 'jig/spacing';
```

**Hint:** Without a load path, Dart Sass from 1.71 on resolves `@use 'pkg:@oktarintentakel/jig' with (…)` through the
package's exports, if your build switches on its Node package importer (`importers : [new sass.NodePackageImporter()]`
in the JS API, `--pkg-importer=node` on the command line). The package also exports every implementation on its own:
`@oktarintentakel/jig/scss`, `/scss-legacy`, `/stylus` and `/stylus-plugin`. Whether your build tool lets you switch
the importer on depends on the tool, which is why the load path is the default here.


### Legacy SCSS

The config is a global variable, defined before the import:

```scss
$JIG_CONFIG: (
	'breakpoints' : (
		'small' : 0,
		'medium' : 768px,
		'large' : 1280px
	)
);

@import 'jig';
```

or (if you are below LibSass 3.6, which does not allow index imports)

```scss
@import 'jig/_index';
```

or (if you want to have more control about what to include)

```scss
@import 'jig/globals';
// optional from here on, in this order of dependency
@import 'jig/util';
@import 'jig/breakpoints';
@import 'jig/vars';
@import 'jig/grid';
@import 'jig/content';
@import 'jig/spacing';
```


### Stylus

The config is a hash, defined before the require:

```stylus
$JIG_CONFIG = {
	'breakpoints' : {
		'small' : 0,
		'medium' : 768px,
		'large' : 1280px
	}
}

@require 'jig'



.teasers
	content-holder($centered:true)
	grid-container()

	> .teaser
		grid-item(12)

		+breakpoint(medium)
			grid-item(6)

		+breakpoint(large)
			grid-item(4)
```

or (if you want to have more control about what to include)

```stylus
@require 'jig/globals'
// optional from here on, in this order of dependency
@require 'jig/util'
@require 'jig/breakpoints'
@require 'jig/vars'
@require 'jig/grid'
@require 'jig/content'
@require 'jig/spacing'
```

For "auto" values inside breakpoint blocks, see Stylus and Auto Breakpoints.


### Configuration

The config is optional, and so is every key in it: each top-level key you leave out, or set to null, keeps its
default. A key you set replaces its default as a whole, so custom breakpoints are the complete list of breakpoints,
not an addition to the default ones. The defaults (as an SCSS map, translate to a hash for Stylus):

```scss
$JIG_CONFIG: (
	'breakpoints' : (
		'small' : 0,
		'medium' : 768px,
		'large' : 1280px
	),
	// defaults to "large", or to the largest breakpoint if there is no "large"
	'print-breakpoint' : 'large',
	'grid' : (
		'columns' : 12,
		'gutters' : (
			'horizontal' : (
				'small' : 20px,
				'medium' : 30px,
				'large' : 40px
			),
			'vertical' : 20px
		)
	),
	'spacing' : (
		'sm' : (
			'small' : 1rem,
			'medium' : 2rem,
			'large' : 3rem
		),
		'md' : (
			'small' : 2rem,
			'medium' : 3rem,
			'large' : 5rem
		),
		'l' : (
			'small' : 3rem,
			'medium' : 5rem,
			'large' : 8rem
		)
	),
	'content' : (
		'padding' : (
			'small' : 20px,
			'medium' : 40px,
			'large' : 80px
		),
		// optional and not set by default, only rendered if set
		'min-width' : null,
		'max-width' : 1600px,
		'base-font-size' : 16px
	),
	// true switches on the CSS vars, see Values or Vars?
	'vars' : false
);
```

By the way: you may also use the constant name `$jig---config` or, for Stylus, leave out the leading `$` in both cases.

**Hint:** Breakpoint names may stay unquoted wherever you pass them (`breakpoint(medium)`), except names starting with
a digit, such as `2xl`: SCSS and Stylus read an unquoted `2xl` as the number 2 with the unit `xl`, which jig takes for
a plain width, so you would get a tiny `min-width` query instead of your breakpoint. Quote those everywhere:
`breakpoint('2xl')`, `set-auto-breakpoint('2xl')`, `gutter-value($breakpoint:'2xl')`.

To see a complete setup, have a look at the `docs/examples` folder: every implementation has its own folder there,
with a `defines` file holding the examples' config, a `main` and a `main-vars` file putting everything together, and
one file per example.



Values or Vars?
---------------

jig works with your preprocessor's values by default: every responsive value (gutters, content paddings, spacings) is
compiled into the CSS, with a media query wherever it changes. With `'vars' : true` in the config, jig defines these
values once as CSS vars instead, and its mixins reference them, so the browser follows the breakpoints:

```scss
@use 'jig' as * with ($JIG_CONFIG : ('vars' : true));

:root {
	// --jig-gutter-horizontal, --jig-gutter-vertical, --jig-content-padding, --jig-spacing-<size>, per breakpoint
	@include define-vars();
}

.sidebar {
	@include grid-container();

	// a var follows the breakpoint by itself, and can be overridden per element
	padding: gutter-var();
}
```

The rule of thumb: what should follow the breakpoint is a `*-var()` (`gutter-var()`, `content-padding-var()`,
`spacing-var()`), while a real number for maths, conditions or media queries stays a `*-value()` with its breakpoint
named. With vars switched on, `*-value()` with "auto" warns, since the matching `*-var()` does that job better.

Vars cost nothing in browser support (every grid-capable browser has them), and they shine where a value changes per
component: override `--jig-gutter-horizontal` on a nested grid, and its gaps and everything inside using `gutter-var()`
follow. The examples page shows every example both ways.



Stylus and Auto Breakpoints
---------------------------

Inside a breakpoint block, jig's `*-value()` helpers default to "auto": the breakpoint of the block they are in. SCSS
gets this for free, since Sass runs a mixin before its content block. Stylus does it the other way round: it evaluates
a block before the block mixin around it, and never again, so `+breakpoint(medium)` comes too late to tell the values
inside which breakpoint they are in.

jig gives you two ways to handle this:

- **Name the breakpoint up front,** with `set-auto-breakpoint()` right before the block, and `+breakpoint()` without
  a name renders the breakpoint you set, so you write it once:

  ```stylus
  .grid
  	set-auto-breakpoint(medium)
  	+breakpoint()
  		padding gutter-value()
  ```

  Passing the breakpoint to the value itself works as well: `gutter-value($breakpoint:medium)`. jig's guard checks
  every block and fails loudly on an "auto" value that resolved to another breakpoint than the block's, so a
  forgotten set never renders a wrong value silently.

- **Use the plugin,** which makes "auto" in breakpoint blocks work exactly like in SCSS, for renderers using it:

  ```js
  import stylus from 'stylus';
  import {jigStylusPlugin} from '@oktarintentakel/jig/stylus-plugin';

  stylus(source).use(jigStylusPlugin()).render();
  ```

  Pass your Stylus module as `jigStylusPlugin({stylus})`, if the plugin might resolve a different copy than your build
  uses.

  With Vite, hand Stylus' `Evaluator` over as well: Vite renders Stylus in a worker thread, which loads a Stylus of
  its own the plugin never patched, and a plugin function cannot be passed to a worker anyway; options carrying an
  `Evaluator` make Vite render in its own process instead. Vite picks the options by the language's name as written,
  so set both: `styl` for `.styl` files, `stylus` for `<style lang="stylus">` blocks (e.g. in Svelte):

  ```js
  // vite.config.js
  import stylus from 'stylus';
  import {jigStylusPlugin} from '@oktarintentakel/jig/stylus-plugin';

  export default {
  	css : {
  		preprocessorOptions : {
  			styl : {use : [jigStylusPlugin({stylus})], Evaluator : stylus.Evaluator},
  			stylus : {use : [jigStylusPlugin({stylus})], Evaluator : stylus.Evaluator},
  		},
  	},
  };
  ```

The rule behind "auto", the same in SCSS, in legacy SCSS and in Stylus with the plugin: a block with a single named
breakpoint resolves "auto" to it, any other block keeps the surrounding one; `set-auto-breakpoint()` applies to the
very next block, at any depth, which uses it up; and every block restores the auto breakpoint it found, so "auto"
values after a nested block still belong to the outer one.

Two more things to know in Stylus:

- **Blocks passed through your own mixins** into `+breakpoint()` need the set before your mixin's call, since Stylus
  evaluates the block where it is written.
- **Stylus writes a selector's declarations before its nested media queries,** while Sass keeps source order. A
  property set both before and after a nested breakpoint block therefore wins at different widths in Stylus than in
  Sass; set it in one place only.



Legacy SCSS
-----------

The legacy implementation keeps the LibSass syntax (`@import`, global functions) for toolchains that cannot use the
module system. It is built and tested with Dart Sass, where it needs these deprecations silenced: `import`,
`global-builtin`, `if-function` and `slash-div` (`silenceDeprecations` in the JS API, `--silence-deprecation` on the
command line).

- **LibSass itself** hoists a rule's declarations above the media queries emitted inside it, Dart Sass keeps source
  order; jig's own mixins are not affected.
- **Two deliberate differences** to the SCSS implementation: `map-get-deep()` is public in legacy SCSS only (LibSass'
  `map-get` takes a single key), and `util.if()` exists in SCSS only (legacy SCSS cannot shadow the built-in `if()`).



Browser Baseline
----------------

jig's output keeps to CSS grid level 1 on purpose, for the widest support: `grid-column-gap` and `grid-row-gap`, no
subgrid, no container queries, no `:has()`, no nesting. Media queries use em (see the last question below). CSS vars
are used only when you switch them on, and every grid-capable browser has them.



Upgrading to 2.0.0
------------------

2.0.0 is a major release, so some things break:

- **"attribute" is now "property"** everywhere, since CSS has properties: `property-for-breakpoints`,
  `properties-for-breakpoints`, `overwrite-breakpoint-for-property`, `overwrite-breakpoint-for-properties`,
  `spacing-based-property` and `spacing-based-properties`, and the parameters likewise (`$property`, `$properties`,
  `$property-name`), which breaks keyword arguments too.
- **`content-holder()`:** a padded holder sets its max width per breakpoint, with that breakpoint's padding, so its
  content never gets wider than the configured max width; an unpadded holder (`$padded:false`) keeps exactly the
  configured content widths instead of adding a padding it does not apply.
- **`overwrite-breakpoint*`** apply to print as well.
- **`breakpoint()` without a breakpoint** renders the breakpoint of a `set-auto-breakpoint()` right before it, and
  fails without one.
- **Stylus fails loudly** on "auto" values a breakpoint block cannot resolve (see Stylus and Auto Breakpoints).
- **The config:** a missing config, and in Stylus null sub-configs, fall back to the defaults.
- **The package** ships only `source/`, the licence and this readme, with subpath exports per implementation.
- **Legacy SCSS** is built and tested with Dart Sass; node-sass is no longer supported, LibSass syntax still is.



Versioning
----------

I'm using semver, so majors are definitely breaking, minors may be breaking and bugfixes should never break anything.



Is This Any Good, Why Should I Use This?
----------------------------------------

Depends. Do you plan to build a classic grid on a modern browser? Are you used to semantic mixins to do something like
this and do you have notoriously bad memory concerning stuff like grid notation?

Are you additionally using a preprocessor like Sass or Stylus and are able to setup a build process using these?

Yes to all? Then this might by your package indeed.

Anyway, this is a rather compact and streamlined package without much fluff. So, in theory you could even just give it
a spin and, if it does not bring to the table what you need, you can even replace it fairly easy with Foundation again.



Why Are the Media Queries in This Project Using em Instead of rem or px?
------------------------------------------------------------------------

<https://zellwk.com/blog/media-query-units/>

TLDR: em is the only unit without browser bugs, which behaves as expected on changes like zooming or changing the
browser's base font size.
