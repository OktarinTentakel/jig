/**
 * ~STYLESHEETS~
 *
 * Compiles stylesheets in either preprocessor, for the examples, the site and the getting-started snippets alike. A
 * stylesheet is described by an object: its `entry` file, its `language` ('scss' or 'stylus'), its `loadPaths`, and
 * optionally Stylus `plugins` and Sass `silenceDeprecations`.
 *
 * @file
 **/



//###[ IMPORTS ]########################################################################################################

import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

import * as sass from 'sass';
import stylus from 'stylus';



//###[ HELPERS ]########################################################################################################

// sass and stylus write absolute source paths into maps, which are machine-bound, so we make them relative
function relativizeSourceMap(sourceMap, outDir){
	return {
		...sourceMap,
		sources : sourceMap.sources.map(source => {
			const sourcePath = source.startsWith('file:') ? fileURLToPath(source) : path.resolve(outDir, source);
			return path.relative(outDir, sourcePath).split(path.sep).join('/');
		}),
	};
}



function compileSass(stylesheet, {isCompressed, hasSourceMap}){
	const result = sass.compile(stylesheet.entry, {
		style : isCompressed ? 'compressed' : 'expanded',
		loadPaths : stylesheet.loadPaths,
		sourceMap : hasSourceMap,
		sourceMapIncludeSources : hasSourceMap,
		silenceDeprecations : stylesheet.silenceDeprecations ?? [],
	});

	return {css : result.css, sourceMap : result.sourceMap ?? null};
}



function compileStylus(stylesheet, {isCompressed, sourceMapDir}){
	return new Promise((resolve, reject) => {
		const renderer = stylus(fs.readFileSync(stylesheet.entry, 'utf8'))
			.set('filename', stylesheet.entry)
			.set('compress', isCompressed)
			.set('include css', true)
			.set('paths', stylesheet.loadPaths)
		;

		if( sourceMapDir !== null ){
			renderer.set('sourcemap', {comment : false, inline : false, basePath : sourceMapDir});
		}

		(stylesheet.plugins ?? []).forEach(plugin => {
			renderer.use(plugin);
		});

		renderer.render((error, css) => {
			if( error ){
				reject(error);
			} else {
				resolve({css, sourceMap : renderer.sourcemap ?? null});
			}
		});
	});
}



//###[ EXPORTS ]########################################################################################################

/**
 * Compiles a stylesheet in memory, with Sass or Stylus as its language says.
 *
 * @param {Object} stylesheet - entry, language, loadPaths, and optionally plugins and silenceDeprecations
 * @param {Object} [options]
 * @param {Boolean} [options.isCompressed=true] - compressed CSS, or expanded for reading
 * @param {?String} [options.sourceMapDir=null] - the folder the CSS will be written to, for a source map relative to
 * it; null for no source map
 * @returns {Promise<{css : String, sourceMap : ?Object}>} the CSS and its source map, if one was asked for
 */
export async function compileStylesheet(stylesheet, {isCompressed=true, sourceMapDir=null}={}){
	return (stylesheet.language === 'stylus')
		? await compileStylus(stylesheet, {isCompressed, sourceMapDir})
		: compileSass(stylesheet, {isCompressed, hasSourceMap : (sourceMapDir !== null)})
	;
}



/**
 * Compiles a stylesheet into a folder as `<name>.css`, with a source map next to it whose paths are relative to that
 * folder, so the map holds on every machine.
 *
 * @param {Object} stylesheet - as for compileStylesheet(), plus its `name`
 * @param {String} outDir - absolute path of the folder to write to
 * @returns {Promise<String>} the written file's name
 */
export async function writeStylesheet(stylesheet, outDir){
	const
		{css, sourceMap} = await compileStylesheet(stylesheet, {sourceMapDir : outDir}),
		fileName = `${stylesheet.name}.css`,
		cssPath = path.join(outDir, fileName)
	;

	fs.mkdirSync(outDir, {recursive : true});
	fs.writeFileSync(cssPath, `${css}\n/*# sourceMappingURL=${fileName}.map */\n`);
	fs.writeFileSync(`${cssPath}.map`, JSON.stringify(relativizeSourceMap(sourceMap, outDir)));

	return fileName;
}
