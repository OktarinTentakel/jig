/**
 * ~TESTS: AUTO BREAKPOINT RULE~
 *
 * One rule for "auto" in every implementation (Stylus with the plugin): a named block resolves "auto" to its own
 * breakpoint, any other keeps the surrounding one; set-auto-breakpoint() applies to the very next block, at any depth,
 * which uses it up (a block without a name renders the breakpoint set); a set no block used up ends with the block it
 * was made in; every block restores the auto breakpoint it found. Stylus without the plugin cannot follow the rule
 * everywhere, but must then fail with a jig error instead of rendering anything else.
 *
 * The cases are written once, as nested nodes, and turned into SCSS and Stylus, so both always describe the same.
 *
 * @file
 **/



//###[ IMPORTS ]########################################################################################################

import {createRequire} from 'node:module';

import test from 'ava';

import {compileScss, compileScssLegacy, compileStylus, normalizeCss} from './helpers.js';



//###[ CONSTANTS ]######################################################################################################

const
	{jigStylusPlugin} = createRequire(import.meta.url)('../source/stylus/plugin.cjs'),

	// a value per default breakpoint, so the output shows where "auto" resolved to
	SCSS_VALUES = '$v: (\'small\' : 1, \'medium\' : 2, \'large\' : 3);',
	STYLUS_VALUES = '$v = {\'small\' : 1, \'medium\' : 2, \'large\' : 3}',

	// properties of `auto` nodes start with this, since only get-auto-breakpoint() quotes its output differently
	AUTO_PREFIX = 'auto-',

	MEDIUM = '@media print,screen and (min-width: 48em)',
	LARGE = '@media print,screen and (min-width: 80em)',
	WIDTH = '@media screen and (min-width: 31.25em)',
	// nested queries, as Sass merges them
	MEDIUM_LARGE = '@media print,screen and (min-width: 48em)and (min-width: 80em)',
	MEDIUM_LANDSCAPE = '@media screen and (min-width: 48em)and (orientation: landscape)',
	MEDIUM_WIDTH = '@media screen and (min-width: 48em)and (min-width: 31.25em)',
	NO_BREAKPOINT_MESSAGE = /jig:breakpoint \| no breakpoint given and no auto breakpoint set/,

	// node kinds: ['set', breakpoint], ['reset'], ['block', definitions, children], ['value', property]
	// (breakpoint-value), ['auto', property] (get-auto-breakpoint), ['plain', property], ['raw', scss, stylus];
	// expected: every rule of the output as "media|selector{declaration", sorted, media empty outside of media
	// queries; isOrdered: the media queries' order is compared as well, which the sorted rules cannot show
	CASES = [
		{
			title : 'a set applies to the next named block, which still resolves to its own breakpoint',
			nodes : {'.a' : [['set', 'large'], ['block', 'medium', [['value', 'top'], ['auto', 'auto-name']]]]},
			expected : [`${MEDIUM}|.a{auto-name:medium`, `${MEDIUM}|.a{top:2`],
		},
		{
			title : 'a set applies to the next unnamed block',
			nodes : {'.a' : [['set', 'large'], ['block', '500px', [['value', 'top']]]]},
			expected : [`${WIDTH}|.a{top:3`],
		},
		{
			title : 'a block without a name renders the set, and the auto breakpoint returns afterwards',
			nodes : {
				'.a' : [['set', 'large'], ['block', '', [['value', 'top']]]],
				'.b' : [['value', 'left']],
			},
			expected : [`${LARGE}|.a{top:3`, '|.b{left:1'],
		},
		{
			title : 'a nested block restores the outer breakpoint',
			nodes : {
				'.a' : [['block', 'medium', [
					['value', 'top'],
					['block', 'landscape', [['value', 'middle']]],
					['block', 'large', [['value', 'deep']]],
					['value', 'bottom'],
				]]],
			},
			expected : [
				`${MEDIUM_LARGE}|.a{deep:3`,
				`${MEDIUM}|.a{bottom:2`,
				`${MEDIUM}|.a{top:2`,
				`${MEDIUM_LANDSCAPE}|.a{middle:2`,
			],
		},
		{
			title : 'an outer value before a nested block belongs to the outer block',
			nodes : {'.a' : [['block', 'medium', [['value', 'top'], ['block', 'large', [['plain', 'x']]]]]]},
			expected : [`${MEDIUM_LARGE}|.a{x:1`, `${MEDIUM}|.a{top:2`],
		},
		{
			title : 'an outer value before a nested block for a smaller breakpoint belongs to the outer block',
			nodes : {'.a' : [['block', 'medium', [['value', 'top'], ['block', 'small', [['plain', 'x']]]]]]},
			expected : [`${MEDIUM}|.a{top:2`, `${MEDIUM}|.a{x:1`],
		},
		{
			title : 'a nested unnamed block keeps the outer breakpoint, also before a nested named block',
			nodes : {
				'.a' : [['block', 'medium', [
					['block', 'landscape', [['value', 'middle']]],
					['block', 'large', [['plain', 'x']]],
				]]],
			},
			expected : [`${MEDIUM_LARGE}|.a{x:1`, `${MEDIUM_LANDSCAPE}|.a{middle:2`],
		},
		{
			title : 'jig mixins rendering queries of their own inside a block leave the outer breakpoint',
			nodes : {
				'.a' : [['block', 'medium', [
					['value', 'top'],
					['raw', '@include property-for-breakpoints(left, (\'large\' : 5));',
						'property-for-breakpoints(left, {\'large\' : 5})'],
					['value', 'bottom'],
				]]],
			},
			expected : [`${MEDIUM_LARGE}|.a{left:5`, `${MEDIUM}|.a{bottom:2`, `${MEDIUM}|.a{top:2`],
		},
		{
			title : 'a set inside a block applies to the next nested block, then the outer breakpoint returns',
			nodes : {
				'.a' : [['block', 'medium', [
					['set', 'large'],
					['block', '', [['value', 'top']]],
					['value', 'bottom'],
				]]],
			},
			expected : [`${MEDIUM_LARGE}|.a{top:3`, `${MEDIUM}|.a{bottom:2`],
		},
		{
			title : 'a set inside a block applies to the next nested unnamed block',
			nodes : {'.a' : [['block', 'medium', [['set', 'large'], ['block', '500px', [['value', 'deep']]]]]]},
			expected : [`${MEDIUM_WIDTH}|.a{deep:3`],
		},
		{
			title : 'a set no block used ends with the block it was made in',
			nodes : {
				'.a' : [['block', 'medium', [
					['block', 'large', [['set', 'small'], ['plain', 'inner']]],
					['block', 'small', [['plain', 'sibling']]],
					['value', 'bottom'],
				]]],
				'.b' : [['value', 'after']],
			},
			expected : [
				`${MEDIUM_LARGE}|.a{inner:1`,
				`${MEDIUM}|.a{bottom:2`,
				`${MEDIUM}|.a{sibling:1`,
				'|.b{after:1',
			],
		},
		{
			title : 'several definitions resolve "auto" each to their own breakpoint',
			nodes : {'.a' : [['block', 'small, medium, large', [['value', 'top']]]]},
			expected : [`${MEDIUM}|.a{top:2`, `${LARGE}|.a{top:3`, '|.a{top:1'],
			isOrdered : true,
		},
		{
			title : 'several definitions render in the order given',
			nodes : {'.a' : [['block', 'large, medium', [['value', 'top']]]]},
			expected : [`${MEDIUM}|.a{top:2`, `${LARGE}|.a{top:3`],
			isOrdered : true,
		},
		{
			title : 'a set inside a named block changes "auto" for what follows in it',
			nodes : {'.a' : [['block', 'medium', [['set', 'large'], ['value', 'top']]]]},
			expected : [`${MEDIUM}|.a{top:3`],
		},
		{
			title : 'a reset inside a named block changes "auto" for what follows in it',
			nodes : {'.a' : [['block', 'medium', [['reset'], ['value', 'top']]]]},
			expected : [`${MEDIUM}|.a{top:1`],
		},
		{
			title : 'a block without a name renders the set before it, whatever its content sets',
			nodes : {'.a' : [['set', 'large'], ['block', '', [['set', 'medium'], ['value', 'top']]]]},
			expected : [`${LARGE}|.a{top:2`],
		},
		{
			title : 'a block without a name renders the set before it, whatever its content resets',
			nodes : {'.a' : [['set', 'large'], ['block', '', [['reset'], ['value', 'top']]]]},
			expected : [`${LARGE}|.a{top:1`],
		},
		{
			title : 'a set is used up by one block only',
			nodes : {
				'.a' : [['block', 'medium', [
					['set', 'large'],
					['block', '', [['plain', 'first']]],
					['block', '', [['plain', 'second']]],
				]]],
			},
			error : NO_BREAKPOINT_MESSAGE,
		},
		{
			title : 'a set before an unnamed block is used up by it, not by a block inside',
			nodes : {'.a' : [['set', 'large'], ['block', '500px', [['block', '', [['plain', 'inner']]]]]]},
			error : NO_BREAKPOINT_MESSAGE,
		},
		{
			title : 'a set no block used does not reach a later block without a name',
			nodes : {
				'.a' : [['block', 'medium', [['set', 'large'], ['plain', 'inner']]]],
				'.b' : [['block', '', [['plain', 'later']]]],
			},
			error : NO_BREAKPOINT_MESSAGE,
		},
	]
;



//###[ HELPERS ]########################################################################################################

function toScss(nodes){
	return nodes.map(([kind, argument, children=[]]) => {
		switch( kind ){
			case 'set': return `@include set-auto-breakpoint(${argument});`;
			case 'reset': return '@include reset-auto-breakpoint();';
			case 'block': return `@include breakpoint(${argument}){ ${toScss(children)} }`;
			case 'value': return `${argument}: breakpoint-value($v);`;
			case 'auto': return `${argument}: get-auto-breakpoint();`;
			case 'raw': return argument;
			default: return `${argument}: 1;`;
		}
	}).join(' ');
}



function toStylus(nodes, depth){
	const indent = '\t'.repeat(depth);

	return nodes.map(([kind, argument, children=[]]) => {
		switch( kind ){
			case 'set': return `${indent}set-auto-breakpoint(${argument})`;
			case 'reset': return `${indent}reset-auto-breakpoint()`;
			case 'block': return `${indent}+breakpoint(${argument})\n${toStylus(children, depth + 1)}`;
			case 'value': return `${indent}${argument} breakpoint-value($v)`;
			case 'auto': return `${indent}${argument} get-auto-breakpoint()`;
			// a raw node's third entry is its Stylus version
			case 'raw': return `${indent}${children}`;
			default: return `${indent}${argument} 1`;
		}
	}).join('\n');
}



// every declaration as "media|selector{declaration", sorted: Stylus writes a selector's own declarations before its
// media queries, Sass in source order, so only the set of rules can be compared; get-auto-breakpoint() returns a
// quoted string in Stylus, so quotes go for its properties only
function toRules(css){
	const rules = [];
	let position = 0;

	(function readBlock(media){
		while( (position < css.length) && (css[position] !== '}') ){
			const
				opening = css.indexOf('{', position),
				head = css.slice(position, opening).trim()
			;

			position = opening + 1;

			if( head.startsWith('@media') ){
				readBlock(`${media}${head}`);
				position += 1;
			} else {
				const closing = css.indexOf('}', position);

				css.slice(position, closing).split(';').filter(declaration => declaration !== '').forEach(declaration => {
					const normalised = declaration.startsWith(AUTO_PREFIX) ? declaration.replace(/["']/g, '') : declaration;
					rules.push(`${media}|${head}{${normalised}`);
				});

				position = closing + 1;
			}
		}
	})('');

	return rules.sort();
}



// the media queries in the order of the output, which matters where several apply at once
function toMediaOrder(css){
	return css.match(/@media[^{]+/g) ?? [];
}



function compileAll(nodes){
	const
		scss = `${SCSS_VALUES}\n${Object.entries(nodes).map(([selector, children]) => {
			return `${selector} { ${toScss(children)} }`;
		}).join('\n')}`,
		stylus = `${STYLUS_VALUES}\n${Object.entries(nodes).map(([selector, children]) => {
			return `${selector}\n${toStylus(children, 1)}`;
		}).join('\n')}`
	;

	return {
		'scss' : () => compileScss(scss),
		'scss-legacy' : () => compileScssLegacy(scss),
		'stylus with the plugin' : () => compileStylus(stylus, {plugins : [jigStylusPlugin()]}),
		'stylus without the plugin' : () => compileStylus(stylus),
	};
}



//###[ TESTS ]##########################################################################################################

for( const {title, nodes, expected, error, isOrdered=false} of CASES ){
	test(title, t => {
		const compilers = compileAll(nodes);

		if( error ){
			for( const [implementation, fCompile] of Object.entries(compilers) ){
				t.throws(fCompile, {message : error}, `${implementation} did not fail as expected`);
			}

			return;
		}

		const
			css = normalizeCss(compilers['scss']()),
			rules = toRules(css),
			legacyCss = normalizeCss(compilers['scss-legacy']()),
			pluginCss = normalizeCss(compilers['stylus with the plugin']())
		;

		t.deepEqual(rules, expected, 'scss does not follow the rule');
		t.deepEqual(toRules(legacyCss), rules, 'scss-legacy differs from scss');
		t.deepEqual(toRules(pluginCss), rules, 'stylus with the plugin differs from scss');

		if( isOrdered ){
			t.deepEqual(toMediaOrder(legacyCss), toMediaOrder(css), 'scss-legacy orders the media queries differently');
			t.deepEqual(toMediaOrder(pluginCss), toMediaOrder(css), 'stylus with the plugin orders them differently');
		}

		// without the plugin, Stylus may fail where it cannot follow the rule, but never render anything else
		let cssWithoutPlugin = null;
		try {
			cssWithoutPlugin = normalizeCss(compilers['stylus without the plugin']());
		} catch( compileError ){
			t.regex(compileError.message, /jig:breakpoint \|/, 'stylus without the plugin failed with no jig error');
		}

		if( cssWithoutPlugin !== null ){
			t.deepEqual(toRules(cssWithoutPlugin), rules, 'stylus without the plugin rendered something else');

			if( isOrdered ){
				t.deepEqual(toMediaOrder(cssWithoutPlugin), toMediaOrder(css), 'stylus without the plugin orders differently');
			}
		}
	});
}
