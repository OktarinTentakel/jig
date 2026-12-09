/**
 * ~TESTS: VARS~
 *
 * @file
 **/



//###[ IMPORTS ]########################################################################################################

import test from 'ava';

import {assertParity, compileScss, compileStylus} from './helpers.js';



//###[ CONSTANTS ]######################################################################################################

const VARS_CONFIG = {'vars' : true};



//###[ TESTS ]##########################################################################################################

test('defines every responsive value as a CSS var per breakpoint', t => {
	const css = assertParity(t, {
		scss : ':root { @include define-vars(); }',
		stylus : ':root\n\tdefine-vars()',
	});

	t.is(css, [
		// plain values come first, values per breakpoint after them
		':root{--jig-gutter-vertical:20px;--jig-gutter-horizontal:20px;--jig-content-padding:20px;',
		'--jig-spacing-sm:1rem;--jig-spacing-md:2rem;--jig-spacing-l:3rem}',
		'@media print,screen and (min-width: 48em){:root{--jig-gutter-horizontal:30px;--jig-content-padding:40px;',
		'--jig-spacing-sm:2rem;--jig-spacing-md:3rem;--jig-spacing-l:5rem}}',
		'@media print,screen and (min-width: 80em){:root{--jig-gutter-horizontal:40px;--jig-content-padding:80px;',
		'--jig-spacing-sm:3rem;--jig-spacing-md:5rem;--jig-spacing-l:8rem}}',
	].join(''));
});



test('references CSS vars with fallbacks and factors', t => {
	const css = assertParity(t, {
		scss : `.probe {
			a: gutter-var();
			b: gutter-var(vertical, -1);
			c: content-padding-var($factor:2);
			d: spacing-var(md);
		}`,
		stylus : [
			'.probe',
			'\ta gutter-var()',
			'\tb gutter-var(vertical, -1)',
			'\tc content-padding-var($factor:2)',
			'\td spacing-var(md)',
		].join('\n'),
	});

	t.is(css, [
		'.probe{',
		'a:var(--jig-gutter-horizontal, 20px);',
		'b:calc(var(--jig-gutter-vertical, 20px)*-1);',
		'c:calc(var(--jig-content-padding, 20px)*2);',
		'd:var(--jig-spacing-md, 2rem)',
		'}',
	].join(''));
});



test('makes the gutter, padding and spacing mixins use vars when switched on', t => {
	const css = assertParity(t, {
		config : VARS_CONFIG,
		scss : `
			.a { @include grid-container(); }
			.b { @include content-holder(); }
			.c { @include spacing-based-properties(('padding-top' : 'md'), 2); }
		`,
		stylus : [
			'.a\n\tgrid-container()',
			'.b\n\tcontent-holder()',
			'.c\n\tspacing-based-properties({\'padding-top\' : \'md\'}, 2)',
		].join('\n'),
	});

	t.is(css, [
		'.a{display:grid;grid-auto-flow:row;grid-template-columns:repeat(12, 1fr);',
		'grid-column-gap:var(--jig-gutter-horizontal, 20px);grid-row-gap:var(--jig-gutter-vertical, 20px)}',
		// the max width follows the padding var, so the content keeps the max content width at every breakpoint
		'.b{max-width:calc(1600px + 2*var(--jig-content-padding, 20px));',
		'padding-left:var(--jig-content-padding, 20px);padding-right:var(--jig-content-padding, 20px)}',
		'.c{padding-top:calc(var(--jig-spacing-md, 2rem)*2)}',
	].join(''));
});



test('renders no gap for a direction without a gutter, with vars just like without', t => {
	const
		PROBE = {scss : '.a { @include grid-container(); }', stylus : '.a\n\tgrid-container()'},
		GRID_CONFIG = {'columns' : 12, 'gutters' : {'horizontal' : '10px'}},
		cssWithVars = assertParity(t, {...PROBE, config : {'vars' : true, 'grid' : GRID_CONFIG}}),
		cssWithoutVars = assertParity(t, {...PROBE, config : {'grid' : GRID_CONFIG}})
	;

	t.is(cssWithVars, [
		'.a{display:grid;grid-auto-flow:row;grid-template-columns:repeat(12, 1fr);',
		'grid-column-gap:var(--jig-gutter-horizontal, 10px)}',
	].join(''));
	t.is(cssWithoutVars, '.a{display:grid;grid-auto-flow:row;grid-template-columns:repeat(12, 1fr);grid-column-gap:10px}');
});



test('warns about "auto" values with vars switched on, stays quiet for explicit breakpoints', t => {
	const scssWarnings = [];
	compileScss('.probe { a: gutter-value(); b: spacing-value(md, large); }', {
		config : VARS_CONFIG,
		logger : {warn : message => { scssWarnings.push(message); }},
	});

	t.is(scssWarnings.length, 1);
	t.regex(scssWarnings[0], /jig:gutter-value \| "auto" with vars switched on/);

	const
		stylusWarnings = [],
		originalWarn = console.warn
	;
	// Stylus' warn() logs through console.warn with a format string first
	console.warn = (...args) => { stylusWarnings.push(args.join(' ')); };
	try {
		compileStylus('.probe\n\ta gutter-value()\n\tb spacing-value(md, large)', {config : VARS_CONFIG});
	} finally {
		console.warn = originalWarn;
	}

	t.is(stylusWarnings.length, 1);
	t.regex(stylusWarnings[0], /jig:gutter-value \| "auto" with vars switched on/);
});
