/*
 * ~TASKS~
 *
 * Build, serve and document jig, run by tasuku. Pick a task with --task:
 * - build: compile all demo stylesheets
 * - start: build, serve docs/ with live reload and rebuild on changes
 * - docs: render the jsdoc references for all implementations
 *
 * Logs go through roarr as JSON lines; the package.json scripts enable it (ROARR_LOG) and pipe the output through
 * `roarr pretty-print`, which adds time and level. Run directly with node, logging stays silent.
 */



//###[ IMPORTS ]########################################################################################################

import fs from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';

import task from 'tasuku';
import yargs from 'yargs';
import {Roarr as log} from 'roarr';
import outdent from 'outdent';
import {deleteAsync as del} from 'del';
import browserSync from 'browser-sync';
import Watcher from 'watcher';
import * as sass from 'sass';
import stylus from 'stylus';



//###[ ARGV ]###########################################################################################################

const
	argv = yargs(process.argv).argv,
	TASK = `${argv.task ?? ''}`.trim(),
	HOST = `${argv.host ?? ''}`.trim() || '0.0.0.0',
	PORT = parseInt(`${argv.port ?? ''}`.trim() || '443', 10),
	// the port the browser uses, which differs from PORT when Docker maps it elsewhere on the host
	PUBLIC_PORT = parseInt(`${argv.publicPort ?? ''}`.trim() || `${PORT}`, 10),
	PROTOCOL = (`${argv.protocol ?? ''}`.trim() === 'http') ? 'http' : 'https'
;



//###[ CONSTANTS ]######################################################################################################

const
	ROOT_DIR = path.dirname(fileURLToPath(import.meta.url)),
	SOURCE_DIR = path.join(ROOT_DIR, 'source'),
	DOCS_DIR = path.join(ROOT_DIR, 'docs'),
	EXAMPLES_DIR = path.join(DOCS_DIR, 'examples'),
	DOCUMENTATION_DIR = path.join(DOCS_DIR, 'documentation'),
	CSS_OUT_DIR = path.join(EXAMPLES_DIR, 'css'),
	CLIENT_DIR = path.join(ROOT_DIR, 'node_modules', '@client'),

	// legacy sources target LibSass and use @import & co. on purpose, Dart Sass only needs to stay quiet about it
	LEGACY_SILENCED_DEPRECATIONS = ['import', 'global-builtin', 'if-function', 'slash-div'],

	// every stylesheet the demo needs, one entry each, compiled in this order
	STYLESHEETS = [
		{
			name : 'scss',
			language : 'scss',
			entry : path.join(EXAMPLES_DIR, 'scss', 'main.scss'),
			loadPaths : [path.join(SOURCE_DIR, 'scss')],
		},
		{
			name : 'scss-legacy',
			language : 'scss',
			entry : path.join(EXAMPLES_DIR, 'scss-legacy', 'main.scss'),
			loadPaths : [path.join(SOURCE_DIR, 'scss-legacy')],
			silenceDeprecations : LEGACY_SILENCED_DEPRECATIONS,
		},
		{
			name : 'stylus',
			language : 'stylus',
			entry : path.join(EXAMPLES_DIR, 'stylus', 'main.styl'),
			loadPaths : [path.join(SOURCE_DIR, 'stylus')],
		},
	],

	// client CSS the demo page loads as it is, before the stylesheets above; copied next to them, since GitHub Pages
	// serves docs/ only, never node_modules
	CLIENT_STYLESHEETS = [
		path.join(CLIENT_DIR, 'normalize.css', 'normalize.css'),
	],

	JSDOC_CONFIGS = [
		'jsdoc.config.scss.json',
		'jsdoc.config.scss-legacy.json',
		'jsdoc.config.stylus.json',
	],

	WATCHER_CONFIG = {
		ignoreInitial : true,
		recursive : true,
	},
	WATCHER_EVENTS = ['add', 'change', 'unlink'],

	BROWSER_SYNC_CONFIG = {
		server : {
			baseDir : DOCS_DIR,
		},
		host : HOST,
		port : PORT,
		https : PROTOCOL === 'https',
		open : false,
		ghostMode : false,
		ui : false,
		notify : false,
		logLevel : 'silent',
	}
;



//###[ HELPERS ]########################################################################################################

// tasuku renders through ink, which keeps console output above its animated task list; roarr's own writer would
// write straight to stdout and tear that list apart. And since stdout is a pipe to the pretty-printer, tasuku has to be
// told it may animate anyway.
function defineTasukuLogging(){
	const roarr = globalThis.ROARR = globalThis.ROARR ?? {};

	roarr.write = message => {
		console.log(message);
	};

	process.stdout.isTTY = true;
}



// during development an unexpected error must not take the server down: logged, the watcher retries on the next save
function keepAliveOnErrors(){
	process.on('uncaughtException', error => {
		log.error(`tasks | unhandled exception: ${error.stack ?? error}`);
	});

	process.on('unhandledRejection', reason => {
		log.error(`tasks | unhandled promise rejection: ${reason?.stack ?? reason}`);
	});
}



// if a task ends too fast, tasuku does not get around to rendering its state, so we give it a moment
function delayTasukuTask(delayMs=250){
	return new Promise(resolve => {
		setTimeout(resolve, delayMs);
	});
}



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



function compileSass(stylesheet){
	const result = sass.compile(stylesheet.entry, {
		style : 'compressed',
		loadPaths : stylesheet.loadPaths,
		sourceMap : true,
		sourceMapIncludeSources : true,
		silenceDeprecations : stylesheet.silenceDeprecations ?? [],
	});

	return {css : result.css, sourceMap : result.sourceMap};
}



function compileStylus(stylesheet){
	return new Promise((resolve, reject) => {
		const renderer = stylus(fs.readFileSync(stylesheet.entry, 'utf8'))
			.set('filename', stylesheet.entry)
			.set('compress', true)
			.set('include css', true)
			.set('paths', stylesheet.loadPaths)
			.set('sourcemap', {comment : false, inline : false, basePath : CSS_OUT_DIR})
		;

		(stylesheet.plugins ?? []).forEach(plugin => {
			renderer.use(plugin);
		});

		renderer.render((error, css) => {
			if( error ){
				reject(error);
			} else {
				resolve({css, sourceMap : renderer.sourcemap});
			}
		});
	});
}



async function compileStylesheet(stylesheet){
	const
		{css, sourceMap} = (stylesheet.language === 'stylus')
			? await compileStylus(stylesheet)
			: compileSass(stylesheet)
		,
		cssPath = path.join(CSS_OUT_DIR, `${stylesheet.name}.css`)
	;

	fs.mkdirSync(CSS_OUT_DIR, {recursive : true});
	fs.writeFileSync(cssPath, `${css}\n/*# sourceMappingURL=${stylesheet.name}.css.map */\n`);
	fs.writeFileSync(`${cssPath}.map`, JSON.stringify(relativizeSourceMap(sourceMap, CSS_OUT_DIR)));
}



function run(command, args){
	return new Promise((resolve, reject) => {
		const child = spawn(command, args, {cwd : ROOT_DIR, stdio : ['ignore', 'pipe', 'pipe']});

		let output = '';
		child.stdout.on('data', data => { output += data; });
		child.stderr.on('data', data => { output += data; });

		child.on('close', code => {
			if( code === 0 ){
				resolve(output);
			} else {
				reject(new Error(`tasks:run | "${command} ${args.join(' ')}" exited with ${code}\n${output}`));
			}
		});
	});
}



function showStartUpDisplay(){
	let message = outdent`

		////////////////////////////////////////////////////////////
		|||
		|||  jig, task "${TASK}"
		|||
	`;

	if( TASK === 'start' ){
		message += outdent`

			|||  Demo and docs are served at ${PROTOCOL}://localhost:${PUBLIC_PORT}/
			|||  (the certificate is self-signed, so wave the browser warning through)
			|||
		`;
	}

	log.info(`${message}\n${'\\'.repeat(60)}\n`);
}



//###[ TASK DEFINITIONS ]###############################################################################################

function buildStyles(message=null){
	return task('building styles', async ({setStatus, setOutput}) => {
		setStatus('building');

		fs.mkdirSync(CSS_OUT_DIR, {recursive : true});
		for( const clientStylesheet of CLIENT_STYLESHEETS ){
			fs.copyFileSync(clientStylesheet, path.join(CSS_OUT_DIR, path.basename(clientStylesheet)));
		}

		for( const stylesheet of STYLESHEETS ){
			await compileStylesheet(stylesheet);
		}

		setStatus('built');
		setOutput(message ?? [
			...CLIENT_STYLESHEETS.map(clientStylesheet => path.basename(clientStylesheet)),
			...STYLESHEETS.map(stylesheet => `${stylesheet.name}.css`),
		].join(', '));
	});
}



function buildDocs(){
	return task('rendering documentation', async ({task : subTask, setStatus}) => {
		setStatus('clearing');
		await del(path.join(DOCUMENTATION_DIR, '**', '*'));

		setStatus('rendering');
		for( const config of JSDOC_CONFIGS ){
			await subTask(config, async ({setOutput}) => {
				await run(path.join(ROOT_DIR, 'node_modules', '.bin', 'jsdoc'), ['-c', config]);
				setOutput(`docs/documentation/${config.replace(/^jsdoc\.config\.|\.json$/g, '')}/`);
			});
		}

		setStatus('rendered');
	});
}



function serve(server){
	return task('serving docs/', async ({setStatus, setOutput}) => {
		setStatus('starting');

		await new Promise(resolve => {
			server.init(BROWSER_SYNC_CONFIG, resolve);
		});

		setStatus('serving');
		setOutput(`${PROTOCOL}://localhost:${PUBLIC_PORT}/`);
	});
}



function watch(server){
	return task('watching sources', async ({setStatus, setOutput, setError}) => {
		setStatus('watching');

		new Watcher([SOURCE_DIR, EXAMPLES_DIR], WATCHER_CONFIG, async (event, targetPath) => {
			if( !WATCHER_EVENTS.includes(event) ) return;

			const eventMessage = `${event}@${path.relative(ROOT_DIR, targetPath)}`;

			// the task line only shows the latest event, the log keeps every one with its time; the Stylus plugin is no
			// stylesheet and no demo stylesheet loads it: once one does, require caches it, and the start script needs
			// `--watch-path=source/stylus/plugin.cjs` to restart on changes to it
			if( /\.(scss|styl)$/.test(targetPath) ){
				log.info(eventMessage);

				try {
					await buildStyles(`${eventMessage} -> rebuilt styles`);
					setError(false);
					setOutput(`${eventMessage} -> rebuilt styles, hot reloading`);
					log.info(`${eventMessage} -> rebuilt styles, hot reloading`);
					server.reload('*.css');
				} catch(error){
					// stay alive during development, the next save gets another try
					setError(error.message);
					log.error(error.message);
				}
			} else if( /\.(html|js)$/.test(targetPath) ){
				setOutput(`${eventMessage} -> reloading`);
				log.info(`${eventMessage} -> reloading`);
				server.reload();
			}
		});
	});
}



//###[ SETUP ]##########################################################################################################

defineTasukuLogging();



//###[ TASKS ]##########################################################################################################

switch( TASK ){
	case 'build':
		showStartUpDisplay();
		await buildStyles();
		await delayTasukuTask();
	break;

	case 'docs':
		showStartUpDisplay();
		await buildDocs();
		await delayTasukuTask();
	break;

	case 'start': {
		showStartUpDisplay();
		keepAliveOnErrors();

		const server = browserSync.create();

		try {
			await buildStyles();
		} catch(error){
			// a broken stylesheet must not keep the server down, the watcher retries on the next save
			log.error(error.message);
		}

		await Promise.all([
			serve(server),
			watch(server),
		]);
	} break;

	default:
		log.error(`tasks | unknown task "${TASK}", choose one with --task=build|start|docs`);
		process.exitCode = 1;
	break;
}
