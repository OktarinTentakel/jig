/**
 * ~TESTS: PACKAGE~
 *
 * Checks the package the way a consumer sees it: a temporary project with jig linked into its node_modules.
 *
 * @file
 **/



//###[ IMPORTS ]########################################################################################################

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';

import test from 'ava';
import * as sass from 'sass';



//###[ CONSTANTS ]######################################################################################################

const
	ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'),
	PACKAGE_NAME = '@oktarintentakel/jig',
	LEGACY_SILENCED_DEPRECATIONS = ['import', 'global-builtin', 'if-function', 'slash-div']
;



//###[ HELPERS ]########################################################################################################

function createConsumer(){
	const
		consumerDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jig-consumer-')),
		scopeDir = path.join(consumerDir, 'node_modules', '@oktarintentakel')
	;

	fs.mkdirSync(scopeDir, {recursive : true});
	fs.symlinkSync(ROOT_DIR, path.join(scopeDir, 'jig'), 'dir');
	fs.writeFileSync(path.join(consumerDir, 'package.json'), JSON.stringify({name : 'consumer', private : true}));

	return consumerDir;
}



//###[ TESTS ]##########################################################################################################

test('resolves every implementation through the pkg: importer', t => {
	const
		consumerDir = createConsumer(),
		importers = [new sass.NodePackageImporter(consumerDir)],
		compile = (source, options={}) => sass.compileString(source, {importers, style : 'compressed', ...options}).css
	;

	try {
		const
			expected = '.a{grid-column-end:span 6}',
			viaDefault = compile(`@use 'pkg:${PACKAGE_NAME}' as jig; .a { @include jig.grid-item(6); }`),
			viaScss = compile(`@use 'pkg:${PACKAGE_NAME}/scss' as jig; .a { @include jig.grid-item(6); }`),
			viaLegacy = compile(
				`@import 'pkg:${PACKAGE_NAME}/scss-legacy'; .a { @include grid-item(6); }`,
				{silenceDeprecations : LEGACY_SILENCED_DEPRECATIONS}
			)
		;

		t.is(viaDefault, expected);
		t.is(viaScss, expected);
		t.is(viaLegacy, expected);
	} finally {
		fs.rmSync(consumerDir, {recursive : true, force : true});
	}
});



test('exports the Stylus plugin', t => {
	const consumerDir = createConsumer();

	try {
		const {jigStylusPlugin} = createRequire(path.join(consumerDir, 'index.js'))(`${PACKAGE_NAME}/stylus-plugin`);
		t.is(typeof jigStylusPlugin, 'function');
	} finally {
		fs.rmSync(consumerDir, {recursive : true, force : true});
	}
});



test('publishes the sources, the licence and the readme only', t => {
	const
		packed = JSON.parse(execFileSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], {cwd : ROOT_DIR})),
		files = packed[0].files.map(file => file.path),
		unexpectedFiles = files.filter(file => !/^(source\/|LICENSE\.md$|README\.md$|package\.json$)/.test(file))
	;

	t.deepEqual(unexpectedFiles, []);
	t.true(files.includes('LICENSE.md'));
	t.true(files.includes('README.md'));
	t.true(files.includes('source/scss/jig/_index.scss'));
	t.true(files.includes('source/scss-legacy/jig/_index.scss'));
	t.true(files.includes('source/stylus/jig/index.styl'));
	t.true(files.includes('source/stylus/plugin.cjs'));
});
