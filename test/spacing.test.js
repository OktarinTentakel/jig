/**
 * ~TESTS: SPACING~
 *
 * @file
 **/



//###[ IMPORTS ]########################################################################################################

import test from 'ava';

import {assertParity, assertParityError} from './helpers.js';



//###[ TESTS ]##########################################################################################################

test('returns spacing sizes per breakpoint', t => {
	const css = assertParity(t, {
		scss : '.probe { a: spacing-value(sm); b: spacing-value(md, large); c: spacing-value(l, medium) * 2; }',
		stylus : '.probe\n\ta spacing-value(sm)\n\tb spacing-value(md, large)\n\tc spacing-value(l, medium) * 2',
	});

	t.is(css, '.probe{a:1rem;b:5rem;c:10rem}');
});



test('renders properties with spacing sizes and factors', t => {
	const css = assertParity(t, {
		scss : `
			.a { @include spacing-based-properties(('padding-top' : 'sm', 'margin-bottom' : 'l'), 2); }
			.b { @include spacing-based-property(margin-top, md); }
		`,
		stylus : [
			'.a',
			'\tspacing-based-properties({\'padding-top\' : \'sm\', \'margin-bottom\' : \'l\'}, 2)',
			'.b',
			'\tspacing-based-property(margin-top, md)',
		].join('\n'),
	});

	t.is(css, [
		'.a{padding-top:2rem;margin-bottom:6rem}',
		'@media print,screen and (min-width: 48em){.a{padding-top:4rem;margin-bottom:10rem}}',
		'@media print,screen and (min-width: 80em){.a{padding-top:6rem;margin-bottom:16rem}}',
		'.b{margin-top:2rem}',
		'@media print,screen and (min-width: 48em){.b{margin-top:3rem}}',
		'@media print,screen and (min-width: 80em){.b{margin-top:5rem}}',
	].join(''));
});



test('fails on unknown spacing sizes, naming the size', t => {
	assertParityError(
		t,
		{scss : '.probe { a: spacing-value(xxl); }', stylus : '.probe\n\ta spacing-value(xxl)'},
		/jig:spacing-value \| unknown size "xxl"/
	);

	assertParityError(
		t,
		{
			scss : '.probe { @include spacing-based-property(margin-top, xxl); }',
			stylus : '.probe\n\tspacing-based-property(margin-top, xxl)',
		},
		/jig:spacing-based-properties \| unknown size "xxl"/
	);
});
