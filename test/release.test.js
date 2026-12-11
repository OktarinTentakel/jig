/**
 * ~TESTS: RELEASE~
 *
 * The release check against the repository's own package.json and lock file, with constructed tag lists, so the
 * tests hold whatever the current version is.
 *
 * @file
 **/



//###[ IMPORTS ]########################################################################################################

import fs from 'node:fs';

import test from 'ava';

import {checkReleaseVersion, compareVersions} from '../tasks/release.js';



//###[ CONSTANTS ]######################################################################################################

const VERSION = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;



//###[ TESTS ]##########################################################################################################

test('orders versions by their numbers, a release above its pre-releases, and pre-releases by number', t => {
	t.true(compareVersions('2.0.0', '1.10.0') > 0);
	t.true(compareVersions('1.10.0', '1.9.3') > 0);
	t.true(compareVersions('2.0.0', '2.0.0-beta3') > 0);
	t.true(compareVersions('2.0.0-beta3', '1.1.0') > 0);
	t.true(compareVersions('2.0.0-beta10', '2.0.0-beta3') > 0);
	t.true(compareVersions('0.1.12-beta', '0.1.12') < 0);
	t.is(compareVersions('2.0.0-beta3', '2.0.0-beta3'), 0);
});



test('accepts a version newer than every tag, and names the newest as the previous one', t => {
	const result = checkReleaseVersion(['v0.1.12-beta', 'v1.0.0', 'v1.1.0']);

	t.is(result.tag, `v${VERSION}`);
	t.is(result.previousTag, 'v1.1.0');
});



test('accepts a first release without any tags', t => {
	t.is(checkReleaseVersion([]).previousTag, null);
});



test('fails on a version that is tagged already', t => {
	t.throws(() => checkReleaseVersion([`v${VERSION}`]), {message : /is tagged already/});
});



test('fails on a version that is not newer than the newest tag', t => {
	t.throws(() => checkReleaseVersion(['v99.0.0']), {message : /is not newer than v99\.0\.0/});
});
