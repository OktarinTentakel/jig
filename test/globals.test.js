/**
 * ~TESTS: GLOBALS~
 *
 * @file
 **/



//###[ IMPORTS ]########################################################################################################

import test from 'ava';

import {assertParity, assertParityError} from './helpers.js';



//###[ CONSTANTS ]######################################################################################################

// reads one value from every sub-config, so defaults and overrides show up in the output
const DEFAULTS_PROBE = {
	scss : `
		.probe {
			gutter: gutter-value($breakpoint:large);
			spacing: spacing-value('md', large);
			padding: content-padding-value(large);
			width: content-width-value();
			font: base-font-size-value();
			@include breakpoint(medium){ probe: medium; }
		}
	`,
	stylus : [
		'.probe',
		'\tgutter gutter-value($breakpoint:large)',
		'\tspacing spacing-value(\'md\', large)',
		'\tpadding content-padding-value(large)',
		'\twidth content-width-value()',
		'\tfont base-font-size-value()',
		'\t+breakpoint(medium)',
		'\t\tprobe medium',
	].join('\n'),
};



//###[ TESTS ]##########################################################################################################

test('uses the defaults without any config', t => {
	const css = assertParity(t, DEFAULTS_PROBE);

	t.regex(css, /gutter:40px;spacing:5rem;padding:80px;width:1600px;font:16px/);
	t.regex(css, /@media print,screen and \(min-width: 48em\)/);
});



test('uses the defaults for sub-configs left out of the config', t => {
	const css = assertParity(t, {
		...DEFAULTS_PROBE,
		config : {'grid' : {'columns' : 6, 'gutters' : {'horizontal' : '8px'}}},
	});

	t.regex(css, /gutter:8px;spacing:5rem;padding:80px;width:1600px;font:16px/);
});



test('uses the defaults for sub-configs set to null', t => {
	const css = assertParity(t, {...DEFAULTS_PROBE, config : {'spacing' : null, 'content' : null}});

	t.regex(css, /gutter:40px;spacing:5rem;padding:80px;width:1600px;font:16px/);
});



test('replaces a sub-config as a whole', t => {
	const css = assertParity(t, {
		...DEFAULTS_PROBE,
		config : {'breakpoints' : {'tiny' : 0, 'medium' : '600px', 'large' : '1000px'}},
	});

	t.regex(css, /@media print,screen and \(min-width: 37\.5em\)/);
});



test('fails on a config that is not a map', t => {
	assertParityError(t, {...DEFAULTS_PROBE, config : '12px'}, /jig:globals \| jig config is not a map/);
});



// Stylus moves media blocks behind the declarations of their selector, so each block gets its own selector
test('prints up to "large" while the breakpoints have one, otherwise up to the largest breakpoint', t => {
	const PRINT_PROBE = {
		scss : `
			.a { @include breakpoint(md){ x: y; } }
			.b { @include breakpoint(xl){ x: y; } }
		`,
		stylus : '.a\n\t+breakpoint(md)\n\t\tx y\n.b\n\t+breakpoint(xl)\n\t\tx y',
	};

	const css = assertParity(t, {
		...PRINT_PROBE,
		config : {'breakpoints' : {'xs' : 0, 'md' : '800px', 'xl' : '1200px'}},
	});

	t.is(css, [
		'@media print,screen and (min-width: 50em){.a{x:y}}',
		'@media print,screen and (min-width: 75em){.b{x:y}}',
	].join(''));

	const cssWithLarge = assertParity(t, {
		scss : '.a { @include breakpoint(xl){ x: y; } }',
		stylus : '.a\n\t+breakpoint(xl)\n\t\tx y',
		config : {'breakpoints' : {'xs' : 0, 'large' : '800px', 'xl' : '1200px'}},
	});

	t.is(cssWithLarge, '@media screen and (min-width: 75em){.a{x:y}}');
});



test('fails on an unknown print breakpoint', t => {
	assertParityError(
		t,
		{...DEFAULTS_PROBE, config : {'print-breakpoint' : 'huge'}},
		/jig:globals \| unknown print breakpoint "huge"/
	);
});
