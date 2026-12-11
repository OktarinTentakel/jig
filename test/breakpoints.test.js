/**
 * ~TESTS: BREAKPOINTS~
 *
 * @file
 **/



//###[ IMPORTS ]########################################################################################################

import {createRequire} from 'node:module';

import test from 'ava';

import {assertParity, assertParityError, compileStylus, normalizeCss} from './helpers.js';



//###[ CONSTANTS ]######################################################################################################

const
	{jigStylusPlugin} = createRequire(import.meta.url)('../source/stylus/plugin.cjs'),

	// Stylus without and with the plugin, for behaviour both must share
	STYLUS_PLUGIN_SETS = [[], [jigStylusPlugin()]]
;



//###[ HELPERS ]########################################################################################################

// renders the query for each definition as a quoted string, one property per definition
function queryProbe(definitions){
	const
		scssLines = definitions.map((definition, i) => `q${i}: build-breakpoint-query(${definition});`),
		stylusLines = definitions.map((definition, i) => `\tq${i} build-breakpoint-query(${definition})`)
	;

	return {
		scss : `.probe {\n${scssLines.join('\n')}\n}`,
		stylus : `.probe\n${stylusLines.join('\n')}`,
	};
}



// a breakpoint block around one declaration
function blockProbe(definitions, {config=null}={}){
	return {
		config,
		scss : `.probe { @include breakpoint(${definitions}){ x: y; } }`,
		stylus : `.probe\n\t+breakpoint(${definitions})\n\t\tx y`,
	};
}



//###[ QUERIES ]########################################################################################################

test('builds queries for named breakpoints and directions', t => {
	const css = assertParity(t, queryProbe([
		'small',
		'medium',
		'medium down',
		'medium only',
		'small only',
		'large only',
		'large down',
	]));

	t.is(css, [
		'.probe{',
		'q0:"";',
		'q1:"(min-width: 48em)";',
		'q2:"(max-width: 79.9375em)";',
		'q3:"(min-width: 48em) and (max-width: 79.9375em)";',
		// min-width 0 only disappears without a max-width, alongside one it is harmless
		'q4:"(min-width: 0) and (max-width: 47.9375em)";',
		'q5:"(min-width: 80em)";',
		'q6:""',
		'}',
	].join(''));
});



test('builds queries for plain widths and orientations', t => {
	const css = assertParity(t, queryProbe(['1200px', '1024px down', 'landscape', 'portrait']));

	t.is(css, [
		'.probe{',
		'q0:"(min-width: 75em)";',
		'q1:"(max-width: 64em)";',
		'q2:"(orientation: landscape)";',
		'q3:"(orientation: portrait)"',
		'}',
	].join(''));
});



test('fails on unknown breakpoints and "only" with a plain width', t => {
	assertParityError(t, queryProbe(['huge']), /jig:build-breakpoint-query \| "huge" is not a defined breakpoint/);
	assertParityError(
		t,
		queryProbe(['1024px only']),
		/jig:build-breakpoint-query \| only named breakpoints can have an "only" range/
	);
});



//###[ BREAKPOINT BLOCKS ]##############################################################################################

test('renders named breakpoints up to the print breakpoint for print as well', t => {
	t.is(assertParity(t, blockProbe('medium')), '@media print,screen and (min-width: 48em){.probe{x:y}}');
	t.is(assertParity(t, blockProbe('large')), '@media print,screen and (min-width: 80em){.probe{x:y}}');
	t.is(assertParity(t, blockProbe('small')), '.probe{x:y}');
});



test('renders breakpoints above the print breakpoint for screen only, "down" ranges always for print', t => {
	const config = {'print-breakpoint' : 'medium'};

	t.is(assertParity(t, blockProbe('large', {config})), '@media screen and (min-width: 80em){.probe{x:y}}');
	t.is(assertParity(t, blockProbe('large down', {config})), '.probe{x:y}');
	t.is(
		assertParity(t, blockProbe('medium down', {config})),
		'@media print,screen and (max-width: 79.9375em){.probe{x:y}}'
	);
});



test('renders plain widths and orientations for screen only', t => {
	t.is(assertParity(t, blockProbe('1200px')), '@media screen and (min-width: 75em){.probe{x:y}}');
	t.is(assertParity(t, blockProbe('landscape')), '@media screen and (orientation: landscape){.probe{x:y}}');
});



test('renders one query per definition', t => {
	t.is(
		assertParity(t, blockProbe('small only, large')),
		[
			'@media print,screen and (min-width: 0)and (max-width: 47.9375em){.probe{x:y}}',
			'@media print,screen and (min-width: 80em){.probe{x:y}}',
		].join('')
	);
});



//###[ VALUES ]#########################################################################################################

test('picks values per breakpoint, mobile first', t => {
	const css = assertParity(t, {
		scss : `
			$values: ('small' : 10px, 'medium' : 20px);
			.probe {
				a: breakpoint-value($values, small);
				b: breakpoint-value($values, medium);
				c: breakpoint-value($values, large);
				d: breakpoint-value(12px, large);
				e: breakpoint-value(('medium' : 5px), small) == null;
			}
		`,
		stylus : [
			'$values = {\'small\' : 10px, \'medium\' : 20px}',
			'.probe',
			'\ta breakpoint-value($values, small)',
			'\tb breakpoint-value($values, medium)',
			'\tc breakpoint-value($values, large)',
			'\td breakpoint-value(12px, large)',
			'\te breakpoint-value({\'medium\' : 5px}, small) == null',
		].join('\n'),
	});

	t.is(css, '.probe{a:10px;b:20px;c:20px;d:12px;e:true}');
});



test('fails on values for an unknown breakpoint', t => {
	assertParityError(
		t,
		{scss : '.probe { a: breakpoint-value(1px, huge); }', stylus : '.probe\n\ta breakpoint-value(1px, huge)'},
		/jig:breakpoint-value \| unknown breakpoint "huge"/
	);
});



//###[ AUTO BREAKPOINT ]################################################################################################

test('resolves "auto" against a breakpoint set beforehand', t => {
	const css = assertParity(t, {
		scss : `
			.probe {
				@include set-auto-breakpoint(large);
				a: breakpoint-value(('small' : 1px, 'large' : 3px));
				@include reset-auto-breakpoint();
				b: breakpoint-value(('small' : 1px, 'large' : 3px));
			}
		`,
		stylus : [
			'.probe',
			'\tset-auto-breakpoint(large)',
			'\ta breakpoint-value({\'small\' : 1px, \'large\' : 3px})',
			'\treset-auto-breakpoint()',
			'\tb breakpoint-value({\'small\' : 1px, \'large\' : 3px})',
		].join('\n'),
	});

	t.is(css, '.probe{a:3px;b:1px}');
});



// Stylus moves media blocks behind the declarations of their selector, so each probe gets its own selector
test('resolves "auto" inside breakpoint blocks (Stylus with set-auto-breakpoint)', t => {
	const css = assertParity(t, {
		scss : `
			.probe-a {
				@include breakpoint(medium){ a: breakpoint-value(('small' : 1px, 'medium' : 2px)); }
			}
			.probe-b {
				@include breakpoint(small){ b: breakpoint-value(('small' : 1px, 'medium' : 2px)); }
			}
		`,
		stylus : [
			'.probe-a',
			'\tset-auto-breakpoint(medium)',
			'\t+breakpoint(medium)',
			'\t\ta breakpoint-value({\'small\' : 1px, \'medium\' : 2px})',
			'.probe-b',
			'\t+breakpoint(small)',
			'\t\tb breakpoint-value({\'small\' : 1px, \'medium\' : 2px})',
		].join('\n'),
	});

	t.is(css, '@media print,screen and (min-width: 48em){.probe-a{a:2px}}.probe-b{b:1px}');
});



test('fails on unknown auto breakpoints', t => {
	assertParityError(
		t,
		{scss : '.probe { @include set-auto-breakpoint(huge); }', stylus : '.probe\n\tset-auto-breakpoint(huge)'},
		/jig:set-auto-breakpoint \| unknown breakpoint "huge"/
	);
});



// Stylus moves media blocks behind the declarations of their selector, so each probe gets its own selector
test('renders the auto breakpoint set right before a breakpoint block without a breakpoint', t => {
	const css = assertParity(t, {
		scss : `
			.probe-a {
				@include set-auto-breakpoint(medium);
				@include breakpoint(){ a: breakpoint-value(('small' : 1px, 'medium' : 2px)); }
			}
			.probe-b {
				@include set-auto-breakpoint(large);
				@include breakpoint(){ padding: gutter-value(); }
			}
		`,
		stylus : [
			'.probe-a',
			'\tset-auto-breakpoint(medium)',
			'\t+breakpoint()',
			'\t\ta breakpoint-value({\'small\' : 1px, \'medium\' : 2px})',
			'.probe-b',
			'\tset-auto-breakpoint(large)',
			'\t+breakpoint()',
			'\t\tpadding gutter-value()',
		].join('\n'),
	});

	t.is(css, [
		'@media print,screen and (min-width: 48em){.probe-a{a:2px}}',
		'@media print,screen and (min-width: 80em){.probe-b{padding:40px}}',
	].join(''));
});



test('fails on a breakpoint block without a breakpoint, unless set-auto-breakpoint came right before', t => {
	const MESSAGE = /jig:breakpoint \| no breakpoint given and no auto breakpoint set/;

	assertParityError(t, blockProbe(''), MESSAGE);

	// every block resets the auto breakpoint, so the next one needs its own call
	assertParityError(
		t,
		{
			scss : `
				.probe {
					@include set-auto-breakpoint(medium);
					@include breakpoint(){ x: y; }
					@include breakpoint(){ x: y; }
				}
			`,
			stylus : '.probe\n\tset-auto-breakpoint(medium)\n\t+breakpoint()\n\t\tx y\n\t+breakpoint()\n\t\tx y',
		},
		MESSAGE
	);

	// a named block sets the auto breakpoint for itself only, never for a following block
	assertParityError(
		t,
		{
			scss : '.probe { @include breakpoint(medium){ x: y; } @include breakpoint(){ x: y; } }',
			stylus : '.probe\n\t+breakpoint(medium)\n\t\tx y\n\t+breakpoint()\n\t\tx y',
		},
		MESSAGE
	);
});



// Stylus parses an unquoted 2xl as the number 2 with the unit xl, so the set name must stay a string on its way
test('renders the set auto breakpoint in a block without a breakpoint, also for names starting with digits', t => {
	const config = {'breakpoints' : {'small' : 0, 'medium' : '600px', '2xl' : '1000px'}, 'print-breakpoint' : 'medium'};

	for( const stylusPlugins of STYLUS_PLUGIN_SETS ){
		const css = assertParity(t, {
			config,
			stylusPlugins,
			scss : `.probe { @include set-auto-breakpoint('2xl'); @include breakpoint(){ x: y; } }`,
			stylus : `.probe\n\tset-auto-breakpoint('2xl')\n\t+breakpoint()\n\t\tx y`,
		});

		t.is(css, '@media screen and (min-width: 62.5em){.probe{x:y}}');
	}
});



// "auto" after a nested block, or after a jig mixin rendering queries of its own, still belongs to the outer block;
// without the plugin, Stylus needs set-auto-breakpoint for the outer block (the plugin's version is in its own tests)
test('restores the outer auto breakpoint after nested blocks and jig mixins', t => {
	const css = assertParity(t, {
		scss : `
			.a { @include breakpoint(medium){ @include breakpoint(landscape){ color: red; } padding: gutter-value(); } }
			.b { @include breakpoint(medium){ @include spacing-based-property(margin-top, md); padding: gutter-value(); } }
		`,
		stylus : [
			'.a',
			'\tset-auto-breakpoint(medium)',
			'\t+breakpoint(medium)',
			'\t\t+breakpoint(landscape)',
			'\t\t\tcolor red',
			'\t\tpadding gutter-value()',
			'.b',
			'\tset-auto-breakpoint(medium)',
			'\t+breakpoint(medium)',
			'\t\tspacing-based-property(margin-top, md)',
			'\t\tpadding gutter-value()',
		].join('\n'),
	});

	t.regex(css, /^@media print,screen and \(min-width: 48em\)\{\.a\{padding:30px\}\}/);
	t.regex(css, /@media print,screen and \(min-width: 48em\)\{\.b\{margin-top:2rem;padding:30px\}\}/);
});



// Stylus moves media blocks behind the declarations of their selector, so the value after the block gets its own
test('restores the auto breakpoint a set-auto-breakpoint replaced, once the block after it is done', t => {
	const css = assertParity(t, {
		scss : `
			.a { @include set-auto-breakpoint(large); @include breakpoint(){ x: y; } }
			.b { padding: gutter-value(); }
		`,
		stylus : '.a\n\tset-auto-breakpoint(large)\n\t+breakpoint()\n\t\tx y\n.b\n\tpadding gutter-value()',
	});

	t.is(css, '@media print,screen and (min-width: 80em){.a{x:y}}.b{padding:20px}');
});



// a set inside a block, used by no block there, must neither outlive the block nor leave its breakpoint behind
test('drops a set-auto-breakpoint inside a block that no block used, once the outermost block is done', t => {
	const css = assertParity(t, {
		scss : `
			.a { @include breakpoint(medium){ @include set-auto-breakpoint(large); x: y; } }
			.b { padding: gutter-value(); }
		`,
		stylus : '.a\n\t+breakpoint(medium)\n\t\tset-auto-breakpoint(large)\n\t\tx y\n.b\n\tpadding gutter-value()',
	});

	t.is(css, '@media print,screen and (min-width: 48em){.a{x:y}}.b{padding:20px}');

	assertParityError(
		t,
		{
			scss : `
				.a { @include breakpoint(medium){ @include set-auto-breakpoint(large); } }
				.b { @include breakpoint(){ x: y; } }
			`,
			stylus : '.a\n\t+breakpoint(medium)\n\t\tset-auto-breakpoint(large)\n.b\n\t+breakpoint()\n\t\tx y',
		},
		/jig:breakpoint \| no breakpoint given and no auto breakpoint set/
	);
});



test('Stylus: fails loudly when "auto" resolved to another breakpoint than the block\'s', t => {
	t.throws(
		() => compileStylus('.probe\n\t+breakpoint(medium)\n\t\ta breakpoint-value({\'small\' : 1px, \'medium\' : 2px})'),
		{message : /jig:breakpoint \| "auto" resolved to "small" inside \+breakpoint\(medium\)/}
	);

	t.throws(
		() => compileStylus([
			'.probe',
			'\tset-auto-breakpoint(large)',
			'\t+breakpoint(medium)',
			'\t\ta breakpoint-value({\'small\' : 1px, \'medium\' : 2px})',
		].join('\n')),
		{message : /jig:breakpoint \| "auto" resolved to "large" inside \+breakpoint\(medium\)/}
	);
});



test('Stylus: fails loudly on "auto" inside a block with several breakpoint definitions', t => {
	t.throws(
		() => compileStylus('.probe\n\t+breakpoint(small, large)\n\t\ta breakpoint-value({\'small\' : 1px})'),
		{message : /jig:breakpoint \| "auto" cannot resolve inside a \+breakpoint\(\) block with several/}
	);
});



test('Stylus: accepts explicit breakpoints, matching auto values and nested blocks', t => {
	const css = normalizeCss(compileStylus([
		'.probe',
		'\t+breakpoint(medium)',
		'\t\ta breakpoint-value({\'small\' : 1px, \'medium\' : 2px}, medium)',
		'\t+breakpoint(small)',
		'\t\tb breakpoint-value({\'small\' : 1px, \'medium\' : 2px})',
		'\t+breakpoint(medium)',
		'\t\tc 3px',
		'\t\tset-auto-breakpoint(large)',
		'\t\t+breakpoint(large)',
		'\t\t\td breakpoint-value({\'small\' : 1px, \'large\' : 4px})',
	].join('\n')));

	t.regex(css, /\.probe\{a:2px\}/);
	t.regex(css, /\.probe\{b:1px\}/);
	t.regex(css, /\.probe\{d:4px\}/);
});



// get-auto-breakpoint() resolves "auto" too, so the check covers it like breakpoint-value()
test('Stylus: fails loudly on get-auto-breakpoint() resolving to another breakpoint than the block\'s', t => {
	t.throws(
		() => compileStylus('.probe\n\tset-auto-breakpoint(large)\n\t+breakpoint(medium)\n\t\tname get-auto-breakpoint()'),
		{message : /jig:breakpoint \| "auto" resolved to "large" inside \+breakpoint\(medium\)/}
	);
});



// without the plugin, every named block needs its own set-auto-breakpoint, the nested one included; each set belongs
// to the block right after it, so the outer block's values after the nested one still resolve to the outer breakpoint
test('Stylus: resolves outer "auto" values after a nested named block with its own set, without the plugin', t => {
	const css = assertParity(t, {
		scss : `
			.probe {
				@include breakpoint(medium){
					@include breakpoint(large){ a: gutter-value(); }
					b: gutter-value();
				}
			}
		`,
		stylus : [
			'.probe',
			'\tset-auto-breakpoint(medium)',
			'\t+breakpoint(medium)',
			'\t\tset-auto-breakpoint(large)',
			'\t\t+breakpoint(large)',
			'\t\t\ta gutter-value()',
			'\t\tb gutter-value()',
		].join('\n'),
	});

	t.regex(css, /@media print,screen and \(min-width: 48em\)\{\.probe\{b:30px\}\}/);
	t.regex(css, /@media print,screen and \(min-width: 48em\)and \(min-width: 80em\)\{\.probe\{a:40px\}\}/);
});



//###[ PROPERTIES ]#####################################################################################################

test('renders properties per breakpoint with shared queries and factors', t => {
	const css = assertParity(t, {
		scss : `
			.probe {
				@include properties-for-breakpoints((
					'font-size' : 12px,
					'line-height' : ('small' : 1, 'large' : 1.25),
					'margin-top' : ('small' : 10px, 'medium' : 20px)
				), 2);
			}
		`,
		stylus : [
			'.probe',
			'\tproperties-for-breakpoints({',
			'\t\t\'font-size\' : 12px,',
			'\t\t\'line-height\' : {\'small\' : 1, \'large\' : 1.25},',
			'\t\t\'margin-top\' : {\'small\' : 10px, \'medium\' : 20px}',
			'\t}, 2)',
		].join('\n'),
	});

	t.is(css, [
		'.probe{font-size:24px;line-height:2;margin-top:20px}',
		'@media print,screen and (min-width: 48em){.probe{margin-top:40px}}',
		'@media print,screen and (min-width: 80em){.probe{line-height:2.5}}',
	].join(''));
});



test('renders a single property per breakpoint', t => {
	const css = assertParity(t, {
		scss : '.probe { @include property-for-breakpoints(padding, (\'small\' : 1px, \'medium\' : 2px)); }',
		stylus : '.probe\n\tproperty-for-breakpoints(padding, {\'small\' : 1px, \'medium\' : 2px})',
	});

	t.is(css, '.probe{padding:1px}@media print,screen and (min-width: 48em){.probe{padding:2px}}');
});



//###[ OVERWRITES ]#####################################################################################################

test('renders overwrites in an always matching query, print included', t => {
	const css = assertParity(t, {
		scss : `
			.probe {
				@include overwrite-breakpoint-for-properties(('font-size' : 12px, 'margin-top' : 20px), 2);
				@include overwrite-breakpoint-for-property(padding, 1px);
				@include overwrite-breakpoint(){ x: y; }
			}
		`,
		stylus : [
			'.probe',
			'\toverwrite-breakpoint-for-properties({\'font-size\' : 12px, \'margin-top\' : 20px}, 2)',
			'\toverwrite-breakpoint-for-property(padding, 1px)',
			'\t+overwrite-breakpoint()',
			'\t\tx y',
		].join('\n'),
	});

	t.is(css, [
		'@media print,screen and (min-width: 0){.probe{font-size:24px;margin-top:40px}}',
		'@media print,screen and (min-width: 0){.probe{padding:1px}}',
		'@media print,screen and (min-width: 0){.probe{x:y}}',
	].join(''));
});



//###[ BLOCKLESS CALLS ]################################################################################################

// in Stylus, a block mixin called without + has no block: jig's render nothing then, as SCSS does without content,
// instead of forwarding the missing block into another block mixin (an endless loop), or rendering the block of a
// mixin whose body made the call
test('renders nothing for block mixins called without a block', t => {
	for( const stylusPlugins of STYLUS_PLUGIN_SETS ){
		const cssInMixin = assertParity(t, {
			stylusPlugins,
			scss : `
				@mixin own-mixin(){
					@include breakpoint(medium);
					@include set-auto-breakpoint(medium);
					@include breakpoint();
					@include overwrite-breakpoint();
					@content;
				}
				.probe { @include own-mixin(){ x: y; } }
			`,
			stylus : [
				'own-mixin()',
				'\tbreakpoint(medium)',
				'\tset-auto-breakpoint(medium)',
				'\tbreakpoint()',
				'\toverwrite-breakpoint()',
				'\t{block}',
				'.probe',
				'\t+own-mixin()',
				'\t\tx y',
			].join('\n'),
		});

		t.is(cssInMixin, '.probe{x:y}');

		const css = assertParity(t, {
			stylusPlugins,
			scss : `
				.probe {
					@include breakpoint(medium);
					@include breakpoint(small down, large up);
					@include set-auto-breakpoint(medium);
					@include breakpoint();
					@include overwrite-breakpoint();
					x: y;
				}
			`,
			stylus : [
				'.probe',
				'\tbreakpoint(medium)',
				'\tbreakpoint(small down, large up)',
				'\tset-auto-breakpoint(medium)',
				'\tbreakpoint()',
				'\toverwrite-breakpoint()',
				'\tx y',
			].join('\n'),
		});

		t.is(css, '.probe{x:y}');
	}
});
