/**
 * ~EXAMPLES~
 *
 * The examples in docs/examples/, for the site build and the tests: the implementations every example is written in,
 * the modes it is written in (SCSS/Stylus vars, jig's CSS vars), the stylesheet every implementation in every mode
 * compiles to (a variant), the examples' data, markup and sources, and the frame width presets taken from their
 * config. What the examples page looks like and how it is rendered belongs to tasks/site.js.
 *
 * @file
 **/



//###[ IMPORTS ]########################################################################################################

import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';

import * as sass from 'sass';

import {ROOT_DIR, readText, toRepositoryPath} from './files.js';
import {compileStylesheet} from './stylesheets.js';

// the plugin is CommonJS, like Stylus itself; require caches it, so the start script restarts on changes to it
const {jigStylusPlugin} = createRequire(import.meta.url)('../source/stylus/plugin.cjs');



//###[ CONSTANTS ]######################################################################################################

const
	SOURCE_DIR = path.join(ROOT_DIR, 'source'),

	// legacy sources target LibSass and use @import & co. on purpose, Dart Sass only needs to stay quiet about it
	LEGACY_SILENCED_DEPRECATIONS = ['import', 'global-builtin', 'if-function', 'slash-div'],

	SOURCE_EXTENSIONS_BY_LANGUAGE = {
		scss : 'scss',
		stylus : 'styl',
	},

	// the narrowest width the examples' content holders are made for: their min-width plus the smallest padding
	MIN_FRAME_WIDTH_PX = 360,

	REPOSITORY_FILE_URL = 'https://github.com/OktarinTentakel/jig/blob/master'
;

export const
	EXAMPLES_DIR = path.join(ROOT_DIR, 'docs', 'examples'),
	// name, title and description of every example, in page order: the page's navigation and sections follow it
	EXAMPLES_DATA = path.join(EXAMPLES_DIR, 'examples.json'),
	// each example's markup, written once and rendered by every variant
	EXAMPLES_MARKUP_DIR = path.join(EXAMPLES_DIR, 'markup'),

	// every implementation the examples are written in, in switcher order, each in its own folder
	IMPLEMENTATIONS = [
		{
			name : 'scss',
			label : 'SCSS',
			language : 'scss',
			loadPaths : [path.join(SOURCE_DIR, 'scss')],
		},
		{
			name : 'scss-legacy',
			label : 'Legacy SCSS',
			language : 'scss',
			loadPaths : [path.join(SOURCE_DIR, 'scss-legacy')],
			silenceDeprecations : LEGACY_SILENCED_DEPRECATIONS,
		},
		{
			name : 'stylus',
			label : 'Stylus',
			language : 'stylus',
			loadPaths : [path.join(SOURCE_DIR, 'stylus')],
		},
		{
			name : 'stylus-plugin',
			label : 'Stylus + plugin',
			language : 'stylus',
			loadPaths : [path.join(SOURCE_DIR, 'stylus')],
			plugins : [jigStylusPlugin()],
		},
	],

	// the ways every example is written: with SCSS or Stylus variables, whose values compile into the CSS with a media
	// query per breakpoint, and with jig's CSS vars switched on, which the browser resolves (`'vars' : true` is a
	// global config switch, so each mode compiles on its own); a mode's files carry its suffix: `main-vars.scss`,
	// `examples-vars/`. The labels say which variables: the switch covers every implementation, a rendering names its
	// own language.
	MODES = [
		{
			name : 'values',
			label : 'SCSS/Stylus vars',
			labelsByLanguage : {
				scss : 'SCSS vars',
				stylus : 'Stylus vars',
			},
			suffix : '',
		},
		{
			name : 'vars',
			label : 'CSS vars',
			suffix : '-vars',
		},
	],

	// every implementation in every mode, one stylesheet each, compiling its examples into the scope class
	// `.implementation-<variant name>`, so all of them share one page
	VARIANTS = IMPLEMENTATIONS.flatMap(implementation => MODES.map(mode => ({
		...implementation,
		name : `${implementation.name}${mode.suffix}`,
		implementationName : implementation.name,
		modeName : mode.name,
		label : `${implementation.label}, ${mode.labelsByLanguage?.[implementation.language] ?? mode.label}`,
		entry : path.join(
			EXAMPLES_DIR,
			implementation.name,
			`main${mode.suffix}.${SOURCE_EXTENSIONS_BY_LANGUAGE[implementation.language]}`
		),
		examplesDir : path.join(EXAMPLES_DIR, implementation.name, `examples${mode.suffix}`),
	})))
;



//###[ HELPERS ]########################################################################################################

function getExampleSourcePath(variant, exampleName){
	const extension = SOURCE_EXTENSIONS_BY_LANGUAGE[variant.language];

	return path.join(variant.examplesDir, `${exampleName}.${extension}`);
}



//###[ EXPORTS ]########################################################################################################

/**
 * Compiles one variant's examples in memory, the way the examples page gets them.
 *
 * @param {Object} variant - one of VARIANTS
 * @returns {Promise<String>} the compressed CSS
 */
export async function compileVariant(variant){
	const {css} = await compileStylesheet(variant);

	return css;
}



/**
 * Reads every example: its data, its markup, and its source in every variant, as the examples page shows them.
 *
 * @returns {Array<Object>} per example its name, title and description, its markup, and per variant a source with
 * implementation and mode name, repository path and URL, language and code
 */
export function readExamples(){
	return JSON.parse(fs.readFileSync(EXAMPLES_DATA, 'utf8')).map(example => ({
		...example,
		markup : readText(path.join(EXAMPLES_MARKUP_DIR, `${example.name}.html`)),
		sources : VARIANTS.map(variant => {
			const sourcePath = getExampleSourcePath(variant, example.name);

			return {
				implementationName : variant.implementationName,
				modeName : variant.modeName,
				path : toRepositoryPath(sourcePath),
				repositoryUrl : `${REPOSITORY_FILE_URL}/${toRepositoryPath(sourcePath)}`,
				language : variant.language,
				code : readText(sourcePath),
			};
		}),
	}));
}



/**
 * Reads the frame width presets from the examples' own jig config, through Sass, so nothing here retypes the
 * breakpoints: one per breakpoint, at its width, but no narrower than the examples are made for.
 *
 * @returns {Array<Object>} per breakpoint its name, width, preset width and a description of the preset
 */
export function readFramePresets(){
	const
		css = sass.compileString(
			[
				'@use \'sass:map\';',
				'@use \'sass:meta\';',
				'@use \'defines\';',
				':root { --breakpoints: #{meta.inspect(map.get(defines.$JIG_CONFIG, \'breakpoints\'))}; }',
			].join('\n'),
			{loadPaths : [path.join(EXAMPLES_DIR, 'scss')]}
		).css,
		breakpointPattern = /"([^"]+)":\s*([\d.]+)(?:px)?/g
	;

	return [...css.matchAll(breakpointPattern)].map(([, name, widthValue]) => {
		const
			widthPx = parseFloat(widthValue),
			isBelowMinimum = (widthPx < MIN_FRAME_WIDTH_PX),
			presetWidthPx = isBelowMinimum ? MIN_FRAME_WIDTH_PX : widthPx
		;

		return {
			name,
			widthPx,
			presetWidthPx,
			presetDescription : isBelowMinimum
				? `${presetWidthPx}px, the narrowest width the examples are made for`
				: `${presetWidthPx}px, where ${name} begins`
			,
		};
	});
}



/**
 * Tells whether a changed file is one of the examples' page sources: their data, their markup, or an
 * implementation's example source.
 *
 * @param {String} filePath - absolute path
 * @returns {Boolean} true if the examples page needs rendering again
 */
export function isExampleSourcePath(filePath){
	return (
		(filePath === EXAMPLES_DATA)
		|| filePath.startsWith(`${EXAMPLES_MARKUP_DIR}${path.sep}`)
		|| VARIANTS.some(variant => filePath.startsWith(`${variant.examplesDir}${path.sep}`))
	);
}
