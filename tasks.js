/**
 * ~TASKS~
 *
 * Build, serve and document jig, run by tasuku. Pick a task with --task:
 * - build: compile the site's stylesheets and render its pages (intro, examples, reference)
 * - start: build, serve docs/ with live reload and rebuild on changes
 * - docs: render the jsdoc references for all implementations
 * - set-version: set the version given with --to in package.json and the readme's install examples
 * - check-release: check the version about to be released against the lock file and the tags given with --tags
 *
 * What the site is made of lives in tasks/site.js, the examples in tasks/examples.js, the release check in
 * tasks/release.js, the log format in tasks/log.js; this file runs them.
 *
 * @file
 **/



//###[ IMPORTS ]########################################################################################################

import fs from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {styleText} from 'node:util';

import task from 'tasuku';
import yargs from 'yargs';
import {deleteAsync as del} from 'del';
import browserSync from 'browser-sync';
import Watcher from 'watcher';

import {log, formatTime} from './tasks/log.js';
import {setVersion, checkReleaseVersion} from './tasks/release.js';
import {EXAMPLES_DIR} from './tasks/examples.js';
import {
	SITE_SOURCE_DIR,
	ASSETS_DIR,
	buildSiteStylesheets,
	buildSitePages,
	isSitePageSourcePath,
} from './tasks/site.js';



//###[ ARGV ]###########################################################################################################

const
	argv = yargs(process.argv).argv,
	TASK = `${argv.task ?? ''}`.trim(),
	HOST = `${argv.host ?? ''}`.trim() || '0.0.0.0',
	PORT = parseInt(`${argv.port ?? ''}`.trim() || '443', 10),
	// the port the browser uses, which differs from PORT when Docker maps it elsewhere on the host
	PUBLIC_PORT = parseInt(`${argv.publicPort ?? ''}`.trim() || `${PORT}`, 10),
	PROTOCOL = (`${argv.protocol ?? ''}`.trim() === 'http') ? 'http' : 'https',
	// the repository's tags for check-release, space-separated, since git runs on the host
	TAGS = `${argv.tags ?? ''}`.trim().split(/\s+/).filter(tag => tag !== ''),
	// the new version for set-version; not --version, which yargs keeps for itself
	TARGET_VERSION = `${argv.to ?? ''}`.trim()
;



//###[ CONSTANTS ]######################################################################################################

const
	ROOT_DIR = path.dirname(fileURLToPath(import.meta.url)),
	SOURCE_DIR = path.join(ROOT_DIR, 'source'),
	DOCS_DIR = path.join(ROOT_DIR, 'docs'),
	DOCUMENTATION_DIR = path.join(DOCS_DIR, 'documentation'),

	JSDOC_CONFIGS = [
		'jsdoc.config.scss.json',
		'jsdoc.config.scss-legacy.json',
		'jsdoc.config.stylus.json',
	],

	PACKAGE_JSON = path.join(ROOT_DIR, 'package.json'),

	// the start-up banner: the logo in jig's red, a tagline, then aligned entries (label column of BANNER_LABEL_WIDTH)
	BANNER_LOGO = [
		'     ██╗██╗ ██████╗ ',
		'     ██║██║██╔════╝ ',
		'     ██║██║██║  ███╗',
		'██   ██║██║██║   ██║',
		'╚█████╔╝██║╚██████╔╝',
		' ╚════╝ ╚═╝ ╚═════╝ ',
	],
	BANNER_TAGLINE = 'classic column grids on native CSS grid',
	BANNER_RULE = '─────────────────────────────────────────────────────────',
	BANNER_INDENT = '  ',
	BANNER_LABEL_WIDTH = 10,

	// the terminal width tasuku is told when stdout is no terminal, see prepareOutputForTasuku()
	TASUKU_COLUMNS = 1000,

	// recent events the watcher task shows under its line, see watch()
	WATCHER_EVENT_LINES = 5,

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

// `docker compose up` gives the container no terminal, so stdout is no TTY there, and tasuku would neither animate
// nor know the width. Without a width it assumes 80 columns: before every update it moves the cursor up by the rows
// its last output took, counting each line longer than the width as wrapped. In a wider terminal such a line does
// not wrap, the cursor lands too high, and every update erases one more line of the log above the list. The real
// width is unknowable there (and Compose prefixes each line), so tasuku gets a width no line reaches. In a real
// terminal (`make build`, `make build-docs`), tasuku reads the actual width and nothing changes. tasuku checks all
// this when the first task starts, so this runs before any; colours are decided at import, hence FORCE_COLOR.
function prepareOutputForTasuku(){
	if( process.stdout.isTTY ) return;

	process.stdout.isTTY = true;
	process.stdout.columns = TASUKU_COLUMNS;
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



// one aligned line of the banner, the label dimmed; an empty label continues the entry above
function formatBannerEntry(label, value){
	return `${BANNER_INDENT}${styleText('gray', label.padEnd(BANNER_LABEL_WIDTH))}${value}`;
}



function showStartUpDisplay(){
	const
		{version} = JSON.parse(fs.readFileSync(PACKAGE_JSON, 'utf8')),
		rule = styleText('gray', `${BANNER_INDENT}${BANNER_RULE}`),
		lines = [
			'',
			...BANNER_LOGO.map(logoLine => styleText('red', `${BANNER_INDENT}${logoLine}`)),
			'',
			`${BANNER_INDENT}${styleText('bold', BANNER_TAGLINE)}`,
			rule,
			formatBannerEntry('version', version),
			formatBannerEntry('task', styleText('bold', TASK)),
		]
	;

	if( TASK === 'start' ){
		lines.push(formatBannerEntry(
			'site',
			styleText(['cyan', 'underline'], `${PROTOCOL}://localhost:${PUBLIC_PORT}/`)
		));

		if( PROTOCOL === 'https' ){
			lines.push(formatBannerEntry(
				'',
				styleText('gray', 'the certificate is self-signed, so wave the browser warning through')
			));
		}
	}

	lines.push(rule, '');

	// no event, so no time and level: the banner stands as it is, above the task list
	log.neutral(lines.join('\n'));
}



//###[ TASK DEFINITIONS ]###############################################################################################

function buildStyles(){
	return task('building styles', async ({setStatus, setOutput}) => {
		setStatus('building');

		const stylesheetNames = await buildSiteStylesheets();

		setStatus('built');
		setOutput(stylesheetNames.join(', '));
	});
}



function buildPages(){
	return task('rendering site pages', async ({setStatus, setOutput}) => {
		setStatus('rendering');

		const pagePaths = await buildSitePages();

		setStatus('rendered');
		setOutput(pagePaths.join(', '));
	});
}



function setNewVersion(){
	return task('setting version', async ({setStatus, setOutput}) => {
		setStatus('setting');

		const {previousVersion, version, readmeReplacements} = setVersion(TARGET_VERSION);

		setStatus('set');
		setOutput(`${previousVersion} -> ${version}: package.json, ${readmeReplacements} install examples in README.md`);
	});
}



function checkRelease(){
	return task('checking release version', async ({setStatus, setOutput}) => {
		setStatus('checking');

		const {tag, previousTag} = checkReleaseVersion(TAGS);

		setStatus('new');
		setOutput(`${tag}, after ${previousTag ?? 'no earlier release'}`);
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



// The task finishes as soon as the watcher runs, and reports afterwards: tasuku animates its spinner, redrawing the
// whole list every 80ms, as long as any task is loading, so a task loading for the server's lifetime would redraw
// forever (and flicker through `docker compose up`). A finished task still redraws on setStatus() and setOutput(),
// so routine events show as a tail of recent lines in its output, and a failure as its status, plus the complete
// error in the log, kept in the scrollback. Not streamPreview, which ends with the task function, and not
// setError(), whose reset puts the task back to loading and restarts the spinner.
// Rebuilds call the build functions directly: a tasuku task per event would grow the list with every save.
function watch(server){
	return task('watching sources', async ({setStatus, setOutput}) => {
		setStatus('watching');

		const recentEvents = [];
		const fReport = message => {
			recentEvents.push(`${formatTime(new Date())}  ${message}`);
			if( recentEvents.length > WATCHER_EVENT_LINES ){
				recentEvents.shift();
			}

			// tasuku marks only the first output line with an arrow, the indent aligns the others with it
			setOutput(recentEvents.join('\n  '));
		};

		// the assets folder also receives the compiled CSS, whose events none of the branches below act on
		new Watcher([SOURCE_DIR, EXAMPLES_DIR, SITE_SOURCE_DIR, ASSETS_DIR], WATCHER_CONFIG, async (event, targetPath) => {
			if( !WATCHER_EVENTS.includes(event) ) return;

			const
				eventMessage = `${event}@${path.relative(ROOT_DIR, targetPath)}`,
				isStylesheet = /\.(scss|styl)$/.test(targetPath),
				isPageSource = isSitePageSourcePath(targetPath)
			;

			// the Stylus plugin is no stylesheet: the start script restarts on changes to it, since require caches it
			if( isStylesheet || isPageSource ){
				try {
					if( isStylesheet ){
						await buildSiteStylesheets();
					}

					// the pages show the example sources, so they follow them; writing them triggers a full reload,
					// reported below as an html event
					if( isPageSource ){
						await buildSitePages();
						fReport(`${eventMessage} -> rebuilt${isStylesheet ? ' styles and' : ''} pages`);
					} else {
						fReport(`${eventMessage} -> rebuilt styles, hot reloading`);
						server.reload('*.css');
					}

					setStatus('watching');
				} catch(error){
					// stay alive during development, the next save gets another try
					setStatus(styleText('red', 'failed, see the log above'));
					fReport(`${eventMessage} -> failed: ${error.message.split('\n')[0]}`);
					log.error(`${eventMessage} failed\n${error.message}`);
				}
			} else if( /\.(html|js)$/.test(targetPath) ){
				fReport(`${eventMessage} -> reloading`);
				server.reload();
			}
		});
	});
}



//###[ SETUP ]##########################################################################################################

prepareOutputForTasuku();



//###[ TASKS ]##########################################################################################################

switch( TASK ){
	case 'build':
		showStartUpDisplay();
		await buildStyles();
		await buildPages();
	break;

	case 'docs':
		showStartUpDisplay();
		await buildDocs();
	break;

	case 'start': {
		showStartUpDisplay();
		keepAliveOnErrors();

		const server = browserSync.create();

		// a broken stylesheet or template must not keep the server down, the watcher retries on the next save
		for( const fBuild of [buildStyles, buildPages] ){
			try {
				await fBuild();
			} catch(error){
				log.error(error.message);
			}
		}

		await Promise.all([
			serve(server),
			watch(server),
		]);
	} break;

	case 'set-version':
		showStartUpDisplay();
		await setNewVersion();
	break;

	case 'check-release':
		showStartUpDisplay();
		await checkRelease();
	break;

	default:
		log.error(`tasks | unknown task "${TASK}", choose one with --task=build|start|docs|set-version|check-release`);
		process.exitCode = 1;
	break;
}
