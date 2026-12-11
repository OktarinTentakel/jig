/**
 * ~SITE~
 *
 * The site GitHub Pages serves from docs/, for tasks.js: its stylesheets (the examples' variants, the site's own and
 * the one for the jsdoc references), and its pages, rendered with Mustache from the templates in docs/site/:
 * - docs/index.html, the intro, with its getting-started snippets compiled and highlighted
 * - docs/examples/index.html, the examples page: toolbar, resizable frame and source panel
 * - docs/examples/frame.html, the examples list inside that frame, complete on its own as well
 * - docs/reference/index.html, the jsdoc references of every implementation in a frame
 *
 * The pages link their stylesheets, scripts and images in docs/assets/. What the examples are made of comes from
 * tasks/examples.js.
 *
 * @file
 **/



//###[ IMPORTS ]########################################################################################################

import fs from 'node:fs';
import path from 'node:path';

import Mustache from 'mustache';
import hljs from 'highlight.js/lib/core';
import css from 'highlight.js/lib/languages/css';
import scss from 'highlight.js/lib/languages/scss';
import stylusLanguage from 'highlight.js/lib/languages/stylus';

import {ROOT_DIR, readText, toRepositoryPath} from './files.js';
import {compileStylesheet, writeStylesheet} from './stylesheets.js';
import {
	EXAMPLES_DIR,
	IMPLEMENTATIONS,
	MODES,
	VARIANTS,
	readExamples,
	readFramePresets,
	isExampleSourcePath,
} from './examples.js';



//###[ CONSTANTS ]######################################################################################################

const
	SOURCE_DIR = path.join(ROOT_DIR, 'source'),
	CLIENT_DIR = path.join(ROOT_DIR, 'node_modules', '@client'),
	DOCS_DIR = path.join(ROOT_DIR, 'docs'),

	PACKAGE_JSON = path.join(ROOT_DIR, 'package.json'),
	// the preprocessors jig is built and tested with, whose versions the intro names
	SASS_PACKAGE_JSON = path.join(ROOT_DIR, 'node_modules', 'sass', 'package.json'),
	STYLUS_PACKAGE_JSON = path.join(ROOT_DIR, 'node_modules', 'stylus', 'package.json'),

	INTRO_TEMPLATE = path.join(DOCS_DIR, 'site', 'intro.mustache'),
	EXAMPLES_PAGE_TEMPLATE = path.join(DOCS_DIR, 'site', 'examples.mustache'),
	EXAMPLES_FRAME_TEMPLATE = path.join(DOCS_DIR, 'site', 'frame.mustache'),
	REFERENCE_TEMPLATE = path.join(DOCS_DIR, 'site', 'reference.mustache'),
	PARTIALS_DIR = path.join(DOCS_DIR, 'site', 'partials'),
	FEATURES_DATA = path.join(DOCS_DIR, 'site', 'features.json'),
	SNIPPETS_DIR = path.join(DOCS_DIR, 'site', 'snippets'),

	ASSETS_CSS_DIR = path.join(DOCS_DIR, 'assets', 'css'),

	INTRO_PAGE = path.join(DOCS_DIR, 'index.html'),
	EXAMPLES_PAGE = path.join(EXAMPLES_DIR, 'index.html'),
	EXAMPLES_FRAME = path.join(EXAMPLES_DIR, 'frame.html'),
	REFERENCE_PAGE = path.join(DOCS_DIR, 'reference', 'index.html'),

	// the getting-started snippets on the intro, in display order, each compiled with the load path its caption
	// names, the way a consumer's build would; the SCSS one's CSS is shown as well
	SNIPPETS = [
		{
			caption : 'SCSS, with the package\'s source/scss in Sass\' load paths',
			language : 'scss',
			entry : path.join(SNIPPETS_DIR, 'getting-started.scss'),
			loadPaths : [path.join(SOURCE_DIR, 'scss')],
		},
		{
			caption : 'Stylus, with the package\'s source/stylus in Stylus\' paths',
			language : 'stylus',
			entry : path.join(SNIPPETS_DIR, 'getting-started.styl'),
			loadPaths : [path.join(SOURCE_DIR, 'stylus')],
		},
	],

	// the jsdoc references (docs/documentation/<name>/), in switcher order, the first one shown by default
	REFERENCES = [
		{name : 'scss', label : 'SCSS'},
		{name : 'scss-legacy', label : 'Legacy SCSS'},
		{name : 'stylus', label : 'Stylus'},
	],

	// the languages the site shows code in, by the names IMPLEMENTATIONS and SNIPPETS use
	HIGHLIGHT_LANGUAGES = {
		css,
		scss,
		stylus : stylusLanguage,
	},

	// client CSS the pages load as it is, before the stylesheets below; copied next to them, since GitHub Pages serves
	// docs/ only, never node_modules
	CLIENT_STYLESHEETS = [
		path.join(CLIENT_DIR, 'normalize.css', 'normalize.css'),
	]
;

export const
	// the pages' sources: templates, partials, data, snippets and the site's own stylesheets
	SITE_SOURCE_DIR = path.join(DOCS_DIR, 'site'),
	// what the pages link: stylesheets (generated), scripts and images
	ASSETS_DIR = path.join(DOCS_DIR, 'assets'),

	// every stylesheet the site needs, compiled in this order: the variants for the examples, the site's own for all
	// its pages, and the one for the jsdoc references (linked by jsdoc/templates/default/tmpl/layout.tmpl)
	SITE_STYLESHEETS = [
		...VARIANTS,
		{
			name : 'site',
			language : 'scss',
			entry : path.join(SITE_SOURCE_DIR, 'site.scss'),
			loadPaths : [path.join(SOURCE_DIR, 'scss')],
		},
		{
			name : 'jsdoc',
			language : 'scss',
			entry : path.join(SITE_SOURCE_DIR, 'jsdoc.scss'),
			loadPaths : [path.join(SOURCE_DIR, 'scss')],
		},
	]
;



//###[ HELPERS ]########################################################################################################

// Mustache's own escaping also encodes `/`, `=` and backticks, which would clutter every source view
function escapeHtml(text){
	return `${text}`
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;')
	;
}



// Highlighted at build time, so the pages need no script for it and look the same without JS; the token colours
// come from the site stylesheet (`.hljs-*`). Returns HTML: highlight.js escapes the code itself, so templates insert
// the result unescaped.
function highlightCode(code, language){
	if( !hljs.getLanguage(language) ){
		hljs.registerLanguage(language, HIGHLIGHT_LANGUAGES[language]);
	}

	return hljs.highlight(code, {language, ignoreIllegals : true}).value;
}



function createGeneratedNotice(templatePath){
	return `<!-- generated by tasks.js from ${toRepositoryPath(templatePath)}, edit the template instead -->`;
}



// every file in the partials folder, by its name without extension (`{{> early-theme}}`)
function readPartials(){
	return Object.fromEntries(
		fs.readdirSync(PARTIALS_DIR)
			.filter(fileName => fileName.endsWith('.mustache'))
			.map(fileName => [path.basename(fileName, '.mustache'), readText(path.join(PARTIALS_DIR, fileName))])
	);
}



function renderTemplate(templatePath, view){
	return `${Mustache.render(readText(templatePath), view, readPartials(), {escape : escapeHtml})}\n`;
}



// renders a template into a page, with the paths from the page to docs/ and to the site's assets in docs/assets/
function writePage(templatePath, pagePath, view){
	const
		pageDir = path.dirname(pagePath),
		fToRelativeDir = targetDir => {
			const relativeDir = path.relative(pageDir, targetDir).split(path.sep).join('/');
			return (relativeDir === '') ? './' : `${relativeDir}/`;
		}
	;

	fs.mkdirSync(pageDir, {recursive : true});
	fs.writeFileSync(pagePath, renderTemplate(templatePath, {
		generatedNotice : createGeneratedNotice(templatePath),
		rootPath : fToRelativeDir(DOCS_DIR),
		assetsPath : fToRelativeDir(ASSETS_DIR),
		...view,
	}));
}



// The getting-started snippets compile like any consumer's stylesheet would, with the package's sources in the load
// paths, so the intro never shows code that does not work; the CSS the SCSS one compiles to is shown as well, the
// Stylus one only has to compile.
async function compileSnippets(){
	const snippets = [];

	let compiledSnippet = '';

	for( const snippet of SNIPPETS ){
		const {css : snippetCss} = await compileStylesheet(snippet, {isCompressed : false});

		if( snippet.language === 'scss' ){
			compiledSnippet = highlightCode(snippetCss, 'css');
		}

		snippets.push({
			caption : snippet.caption,
			language : snippet.language,
			code : highlightCode(readText(snippet.entry), snippet.language),
		});
	}

	return {snippets, compiledSnippet};
}



//###[ EXPORTS ]########################################################################################################

/**
 * Compiles every stylesheet of the site into docs/assets/css/, with relative source maps, and copies the client
 * stylesheets next to them.
 *
 * @returns {Promise<Array<String>>} the names of the written stylesheets, in loading order
 */
export async function buildSiteStylesheets(){
	fs.mkdirSync(ASSETS_CSS_DIR, {recursive : true});

	const fileNames = CLIENT_STYLESHEETS.map(clientStylesheet => {
		const fileName = path.basename(clientStylesheet);

		fs.copyFileSync(clientStylesheet, path.join(ASSETS_CSS_DIR, fileName));

		return fileName;
	});

	for( const stylesheet of SITE_STYLESHEETS ){
		fileNames.push(await writeStylesheet(stylesheet, ASSETS_CSS_DIR));
	}

	return fileNames;
}



/**
 * Renders the site's pages from their templates: the intro (with its compiled snippets), the examples page and its
 * frame (from the examples' data, markup and sources), and the reference page.
 *
 * @returns {Promise<Array<String>>} the written files, relative to the repository
 */
export async function buildSitePages(){
	const
		{version, author} = JSON.parse(fs.readFileSync(PACKAGE_JSON, 'utf8')),
		sassVersion = JSON.parse(fs.readFileSync(SASS_PACKAGE_JSON, 'utf8')).version,
		stylusVersion = JSON.parse(fs.readFileSync(STYLUS_PACKAGE_JSON, 'utf8')).version,
		{snippets, compiledSnippet} = await compileSnippets(),
		variants = VARIANTS.map(variant => ({
			name : variant.name,
			implementationName : variant.implementationName,
			modeName : variant.modeName,
			label : variant.label,
		})),
		examples = readExamples().map(example => ({
			...example,
			renderings : variants,
			sources : example.sources.map(source => ({
				...source,
				code : highlightCode(source.code, source.language),
			})),
		})),
		implementations = IMPLEMENTATIONS.map((implementation, index) => ({
			name : implementation.name,
			label : implementation.label,
			key : `${index + 1}`,
		})),
		modes = MODES.map(mode => ({
			name : mode.name,
			label : mode.label,
		}))
	;

	writePage(INTRO_TEMPLATE, INTRO_PAGE, {
		isIntroPage : true,
		features : JSON.parse(fs.readFileSync(FEATURES_DATA, 'utf8')),
		snippets,
		compiledSnippet,
		version,
		author,
		sassVersion,
		stylusVersion,
	});

	writePage(EXAMPLES_FRAME_TEMPLATE, EXAMPLES_FRAME, {
		variants,
		examples,
	});

	writePage(EXAMPLES_PAGE_TEMPLATE, EXAMPLES_PAGE, {
		isExamplesPage : true,
		implementations,
		implementationCount : implementations.length,
		modes,
		breakpoints : readFramePresets(),
		examples,
	});

	writePage(REFERENCE_TEMPLATE, REFERENCE_PAGE, {
		isReferencePage : true,
		references : REFERENCES,
		defaultReference : REFERENCES[0].name,
	});

	return [INTRO_PAGE, EXAMPLES_PAGE, EXAMPLES_FRAME, REFERENCE_PAGE].map(toRepositoryPath);
}



/**
 * Tells whether a changed file is one the site's pages are rendered from: a template, a partial, page data, a
 * getting-started snippet, or one of the examples' page sources. The site's stylesheets are no page sources, only
 * stylesheets.
 *
 * @param {String} filePath - absolute path
 * @returns {Boolean} true if the pages need rendering again
 */
export function isSitePageSourcePath(filePath){
	return (
		(
			filePath.startsWith(`${SITE_SOURCE_DIR}${path.sep}`)
			&& /\.(mustache|json)$/.test(filePath)
		)
		|| filePath.startsWith(`${SNIPPETS_DIR}${path.sep}`)
		|| isExampleSourcePath(filePath)
	);
}
