/**
 * ~TEST HELPERS~
 *
 * Compile one snippet in every implementation and compare the results. Configs are plain JS objects, turned into an
 * SCSS map or a Stylus hash; values are written into the stylesheet as they are, so `'768px'` becomes `768px` and
 * `"'large'"` becomes a quoted string.
 *
 * @file
 **/



//###[ IMPORTS ]########################################################################################################

import path from 'node:path';
import {fileURLToPath} from 'node:url';

import * as sass from 'sass';
import stylus from 'stylus';



//###[ CONSTANTS ]######################################################################################################

const
	ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'),
	SCSS_DIR = path.join(ROOT_DIR, 'source', 'scss'),
	SCSS_LEGACY_DIR = path.join(ROOT_DIR, 'source', 'scss-legacy'),
	STYLUS_DIR = path.join(ROOT_DIR, 'source', 'stylus'),

	// the legacy sources target LibSass on purpose, Dart Sass only needs to stay quiet about it
	LEGACY_SILENCED_DEPRECATIONS = ['import', 'global-builtin', 'if-function', 'slash-div']
;

export const IMPLEMENTATIONS = ['scss', 'scss-legacy', 'stylus'];



//###[ HELPERS ]########################################################################################################

function toScssValue(value){
	if( (value !== null) && (typeof value === 'object') ){
		const entries = Object.entries(value).map(([key, entry]) => `'${key}' : ${toScssValue(entry)}`);
		return `(${entries.join(', ')})`;
	}

	return (value === null) ? 'null' : `${value}`;
}



function toStylusValue(value){
	if( (value !== null) && (typeof value === 'object') ){
		const entries = Object.entries(value).map(([key, entry]) => `'${key}' : ${toStylusValue(entry)}`);
		return `{${entries.join(', ')}}`;
	}

	return (value === null) ? 'null' : `${value}`;
}



// one formatting for every compiler: Dart Sass re-reads plain CSS and writes it compressed
export function normalizeCss(css){
	return sass.compileString(css, {syntax : 'css', style : 'compressed'}).css;
}



//###[ COMPILERS ]######################################################################################################

export function compileScss(body, {config=null, silenceDeprecations=[], logger=undefined}={}){
	// `as *` also pulls in $JIG_CONFIG, so the config goes into `with` directly instead of through a root variable
	const useLine = (config === null)
		? '@use \'jig\' as *;'
		: `@use 'jig' as * with ($JIG_CONFIG : ${toScssValue(config)});`
	;

	return sass.compileString(`${useLine}\n${body}`, {
		loadPaths : [SCSS_DIR],
		style : 'compressed',
		silenceDeprecations,
		logger,
	}).css;
}



export function compileScssLegacy(body, {config=null}={}){
	const configLine = (config === null) ? '' : `$JIG_CONFIG: ${toScssValue(config)};\n`;

	return sass.compileString(`${configLine}@import 'jig';\n${body}`, {
		loadPaths : [SCSS_LEGACY_DIR],
		style : 'compressed',
		silenceDeprecations : LEGACY_SILENCED_DEPRECATIONS,
	}).css;
}



export function compileStylus(body, {config=null, plugins=[]}={}){
	const
		configLine = (config === null) ? '' : `$JIG_CONFIG = ${toStylusValue(config)}\n`,
		renderer = stylus(`${configLine}@require 'jig'\n${body}`)
			.set('paths', [STYLUS_DIR])
			.set('compress', true)
	;

	plugins.forEach(plugin => {
		renderer.use(plugin);
	});

	return renderer.render();
}



//###[ ASSERTIONS ]#####################################################################################################

/**
 * Compiles the same snippet in every implementation, asserts identical CSS and returns it.
 *
 * @param {Object} t - the AVA execution context
 * @param {Object} snippet
 * @param {String} snippet.scss - body for both SCSS flavours, jig's members are available without namespace
 * @param {String} snippet.stylus - body for Stylus
 * @param {?Object} [snippet.config=null] - jig config, omitted entirely when null
 * @param {Array<Function>} [snippet.stylusPlugins=[]] - Stylus plugins to use
 * @returns {String} the normalised CSS
 */
export function assertParity(t, {scss, stylus : stylusBody, config=null, stylusPlugins=[]}){
	const
		results = {
			'scss' : normalizeCss(compileScss(scss, {config})),
			'scss-legacy' : normalizeCss(compileScssLegacy(scss, {config})),
			'stylus' : normalizeCss(compileStylus(stylusBody, {config, plugins : stylusPlugins})),
		}
	;

	t.is(results['scss-legacy'], results['scss'], 'scss-legacy differs from scss');
	t.is(results['stylus'], results['scss'], 'stylus differs from scss');

	return results['scss'];
}



/**
 * Asserts that every implementation fails to compile the snippet with a matching error message.
 *
 * @param {Object} t - the AVA execution context
 * @param {Object} snippet - see assertParity
 * @param {RegExp} message - expected in every error message
 */
export function assertParityError(t, {scss, stylus : stylusBody, config=null, stylusPlugins=[]}, message){
	t.throws(() => compileScss(scss, {config}), {message}, 'scss did not fail as expected');
	t.throws(() => compileScssLegacy(scss, {config}), {message}, 'scss-legacy did not fail as expected');
	t.throws(
		() => compileStylus(stylusBody, {config, plugins : stylusPlugins}),
		{message},
		'stylus did not fail as expected'
	);
}
