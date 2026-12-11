/**
 * ~FILES~
 *
 * Paths and file helpers the build modules in tasks/ share: the repository root, text files read the way pages insert
 * them, and paths as the repository names them.
 *
 * @file
 **/



//###[ IMPORTS ]########################################################################################################

import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';



//###[ CONSTANTS ]######################################################################################################

export const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');



//###[ EXPORTS ]########################################################################################################

/**
 * Reads a text file without its trailing newlines, so templates and source views insert it without a blank line.
 *
 * @param {String} filePath - absolute path
 * @returns {String} the file's text
 */
export function readText(filePath){
	return fs.readFileSync(filePath, 'utf8').replace(/\n+$/, '');
}



/**
 * Turns an absolute path into the repository's own, with forward slashes on every system.
 *
 * @param {String} filePath - absolute path inside the repository
 * @returns {String} the path relative to the repository root, e.g. `docs/site/intro.mustache`
 */
export function toRepositoryPath(filePath){
	return path.relative(ROOT_DIR, filePath).split(path.sep).join('/');
}
