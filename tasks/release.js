/**
 * ~RELEASE~
 *
 * Versions and releases, for `make set-version` and `make release`, which run this in the container:
 * - setVersion() sets a new version where it is written by hand: package.json and the readme's install examples
 *   (generated pages and the lock file follow through their own builds)
 * - checkReleaseVersion() checks that the version about to be released is consistent and new: package.json and
 *   package-lock.json name the same version, and it is newer than every existing release tag, which make passes in,
 *   since git runs on the host
 *
 * @file
 **/



//###[ IMPORTS ]########################################################################################################

import fs from 'node:fs';
import path from 'node:path';

import {ROOT_DIR} from './files.js';



//###[ CONSTANTS ]######################################################################################################

const
	PACKAGE_JSON = path.join(ROOT_DIR, 'package.json'),
	PACKAGE_LOCK = path.join(ROOT_DIR, 'package-lock.json'),
	README = path.join(ROOT_DIR, 'README.md'),

	// the version line of package.json, replaced in place, so the file keeps its layout
	PACKAGE_VERSION_PATTERN = /^(\s*"version"\s*:\s*")([^"]*)(")/m,
	// what in the readme names the version to install: a tag (`jig#v2.0.0`) or a registry version (`jig@2.0.0`);
	// mentions of the major line, like "Upgrading to 2.0.0", stay as they are
	README_VERSION_PREFIXES = ['jig#v', 'jig@'],

	// major.minor.patch with an optional pre-release (`0.1.12-beta`); build metadata is not used here
	VERSION_PATTERN = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/,
	TAG_PREFIX = 'v'
;



//###[ HELPERS ]########################################################################################################

function escapeRegExp(text){
	return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}



function parseVersion(version){
	const match = `${version}`.match(VERSION_PATTERN);
	if( match === null ) return null;

	return {
		numbers : match.slice(1, 4).map(part => parseInt(part, 10)),
		preRelease : match[4] ?? null,
	};
}



//###[ EXPORTS ]########################################################################################################

/**
 * Orders two versions the way jig's tags need it: by their numbers first, then a release above its pre-releases, and
 * pre-releases by their numbers, so `beta10` follows `beta3`.
 *
 * @param {String} a - a version, e.g. `2.0.0-beta3`
 * @param {String} b - another version
 * @throws {Error} if either is no valid version
 * @returns {Number} below 0 if a is older, 0 if both are the same, above 0 if a is newer
 */
export function compareVersions(a, b){
	const
		versionA = parseVersion(a),
		versionB = parseVersion(b)
	;

	if( (versionA === null) || (versionB === null) ){
		throw new Error(`release:compareVersions | "${(versionA === null) ? a : b}" is no valid version`);
	}

	for( let i = 0; i < 3; i++ ){
		if( versionA.numbers[i] !== versionB.numbers[i] ) return versionA.numbers[i] - versionB.numbers[i];
	}

	if( versionA.preRelease === versionB.preRelease ) return 0;
	if( versionA.preRelease === null ) return 1;
	if( versionB.preRelease === null ) return -1;

	return versionA.preRelease.localeCompare(versionB.preRelease, 'en', {numeric : true});
}





/**
 * Sets a new version in package.json and in the readme's install examples. The lock file, the generated pages and the
 * references follow from `npm install --package-lock-only`, `make build` and `make build-docs`.
 *
 * @param {String} newVersion - the new version, e.g. `2.0.0-beta4`
 * @throws {Error} if the new version is no valid version, or not newer than the current one
 * @returns {{previousVersion : String, version : String, readmeReplacements : Number}} the old and the new version,
 * and how many install examples in the readme changed
 */
export function setVersion(newVersion){
	const
		version = `${newVersion ?? ''}`.trim(),
		packageJsonText = fs.readFileSync(PACKAGE_JSON, 'utf8'),
		previousVersion = packageJsonText.match(PACKAGE_VERSION_PATTERN)?.[2] ?? null
	;

	if( parseVersion(version) === null ){
		throw new Error(`release:setVersion | "${version}" is no valid version, e.g. 2.0.0 or 2.0.0-beta4`);
	}

	if( previousVersion === null ){
		throw new Error('release:setVersion | package.json has no version line to replace');
	}

	if( compareVersions(version, previousVersion) <= 0 ){
		throw new Error(`release:setVersion | ${version} is not newer than the current ${previousVersion}`);
	}

	fs.writeFileSync(PACKAGE_JSON, packageJsonText.replace(PACKAGE_VERSION_PATTERN, `$1${version}$3`));

	// the version as plain text, ending where the version does, so 2.0.0 never matches inside 2.0.0-beta3
	const
		readmeVersionPattern = new RegExp(
			`(${README_VERSION_PREFIXES.map(escapeRegExp).join('|')})${escapeRegExp(previousVersion)}(?![\\w.-])`,
			'g'
		),
		readmeText = fs.readFileSync(README, 'utf8'),
		readmeReplacements = [...readmeText.matchAll(readmeVersionPattern)].length
	;

	fs.writeFileSync(README, readmeText.replace(readmeVersionPattern, `$1${version}`));

	return {previousVersion, version, readmeReplacements};
}



/**
 * Checks the version in package.json against the lock file and the existing tags.
 *
 * @param {Array<String>} tags - the repository's tags, local and fetched, e.g. `['v1.0.0', 'v1.1.0']`
 * @throws {Error} if the versions disagree, the version is no valid semver, is tagged already, or is not newer than
 * the newest release tag
 * @returns {{version : String, tag : String, previousTag : ?String}} the version, its tag and the newest tag before it
 */
export function checkReleaseVersion(tags){
	const
		packageJson = JSON.parse(fs.readFileSync(PACKAGE_JSON, 'utf8')),
		packageLock = JSON.parse(fs.readFileSync(PACKAGE_LOCK, 'utf8')),
		version = packageJson.version,
		lockVersions = [packageLock.version, packageLock.packages?.['']?.version],
		tag = `${TAG_PREFIX}${version}`
	;

	if( parseVersion(version) === null ){
		throw new Error(`release:checkReleaseVersion | "${version}" in package.json is no valid version`);
	}

	if( lockVersions.some(lockVersion => lockVersion !== version) ){
		throw new Error(
			`release:checkReleaseVersion | package-lock.json names ${lockVersions.join(' and ')}, package.json `
			+ `${version}; run \`make install\` after changing the version`
		);
	}

	if( tags.includes(tag) ){
		throw new Error(`release:checkReleaseVersion | ${tag} is tagged already, raise the version in package.json`);
	}

	const
		releaseTags = tags
			.filter(existingTag => existingTag.startsWith(TAG_PREFIX))
			.map(existingTag => ({tag : existingTag, version : existingTag.slice(TAG_PREFIX.length)}))
			// tags of other shapes are no releases of this scheme, and ignored
			.filter(existingTag => parseVersion(existingTag.version) !== null)
			.sort((a, b) => compareVersions(a.version, b.version)),
		newestTag = releaseTags.at(-1) ?? null
	;

	if( (newestTag !== null) && (compareVersions(version, newestTag.version) <= 0) ){
		throw new Error(
			`release:checkReleaseVersion | ${tag} is not newer than ${newestTag.tag}, raise the version in package.json`
		);
	}

	return {version, tag, previousTag : newestTag?.tag ?? null};
}
