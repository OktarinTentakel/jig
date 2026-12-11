/**
 * ~TESTS: STYLUS PLUGIN~
 *
 * @file
 **/



//###[ IMPORTS ]########################################################################################################

import {createRequire} from 'node:module';

import test from 'ava';
import stylus from 'stylus';

import {assertParity, assertParityError, compileStylus, normalizeCss} from './helpers.js';



//###[ CONSTANTS ]######################################################################################################

const {jigStylusPlugin} = createRequire(import.meta.url)('../source/stylus/plugin.cjs');



//###[ TESTS ]##########################################################################################################

test('resolves "auto" inside breakpoint blocks exactly like SCSS', t => {
	const css = assertParity(t, {
		stylusPlugins : [jigStylusPlugin()],
		scss : `
			$breakpoint: large;
			.a { @include breakpoint(medium){ padding: gutter-value(); } }
			.b { @include breakpoint($breakpoint){ padding: gutter-value(); } }
			.c { @include breakpoint(medium only){ margin: spacing-value(md); } }
			.d { padding: gutter-value(); }
		`,
		stylus : [
			'$breakpoint = large',
			'.a\n\t+breakpoint(medium)\n\t\tpadding gutter-value()',
			'.b\n\t+breakpoint($breakpoint)\n\t\tpadding gutter-value()',
			'.c\n\t+breakpoint(medium only)\n\t\tmargin spacing-value(md)',
			'.d\n\tpadding gutter-value()',
		].join('\n'),
	});

	t.is(css, [
		'@media print,screen and (min-width: 48em){.a{padding:30px}}',
		'@media print,screen and (min-width: 80em){.b{padding:40px}}',
		'@media print,screen and (min-width: 48em)and (max-width: 79.9375em){.c{margin:3rem}}',
		'.d{padding:20px}',
	].join(''));
});



// Stylus would evaluate the block once for all definitions, so the plugin runs it once per definition, like SCSS
test('resolves "auto" per definition in blocks with several definitions, exactly like SCSS', t => {
	const css = assertParity(t, {
		stylusPlugins : [jigStylusPlugin()],
		scss : '.a { @include breakpoint(medium, large){ padding: gutter-value(); } }',
		stylus : '.a\n\t+breakpoint(medium, large)\n\t\tpadding gutter-value()',
	});

	t.is(css, [
		'@media print,screen and (min-width: 48em){.a{padding:30px}}',
		'@media print,screen and (min-width: 80em){.a{padding:40px}}',
	].join(''));
});



test('restores the outer auto breakpoint after nested blocks and jig mixins, exactly like SCSS', t => {
	const css = assertParity(t, {
		stylusPlugins : [jigStylusPlugin()],
		scss : `
			.a { @include breakpoint(medium){ @include breakpoint(landscape){ color: red; } padding: gutter-value(); } }
			.b { @include breakpoint(medium){ @include spacing-based-property(margin-top, md); padding: gutter-value(); } }
			.c { @include breakpoint(medium){ a: gutter-value(); @include breakpoint(large){ b: gutter-value(); } } }
			.d { padding: gutter-value(); }
		`,
		stylus : [
			'.a\n\t+breakpoint(medium)\n\t\t+breakpoint(landscape)\n\t\t\tcolor red\n\t\tpadding gutter-value()',
			'.b\n\t+breakpoint(medium)\n\t\tspacing-based-property(margin-top, md)\n\t\tpadding gutter-value()',
			'.c\n\t+breakpoint(medium)\n\t\ta gutter-value()\n\t\t+breakpoint(large)\n\t\t\tb gutter-value()',
			'.d\n\tpadding gutter-value()',
		].join('\n'),
	});

	t.regex(css, /^@media print,screen and \(min-width: 48em\)\{\.a\{padding:30px\}\}/);
	t.regex(css, /@media print,screen and \(min-width: 48em\)\{\.b\{margin-top:2rem;padding:30px\}\}/);
	t.regex(css, /\{\.c\{a:30px\}\}/);
	t.regex(css, /\{\.c\{b:40px\}\}/);
	t.regex(css, /\.d\{padding:20px\}$/);
});



// Stylus moves media blocks behind the declarations of their selector, so the value after the block gets its own
test('resolves "auto" to a named block\'s own breakpoint even after a set for another one, exactly like SCSS', t => {
	const css = assertParity(t, {
		stylusPlugins : [jigStylusPlugin()],
		scss : `
			.a { @include set-auto-breakpoint(large); @include breakpoint(medium){ x: gutter-value(); } }
			.b { padding: gutter-value(); }
		`,
		stylus : [
			'.a\n\tset-auto-breakpoint(large)\n\t+breakpoint(medium)\n\t\tx gutter-value()',
			'.b\n\tpadding gutter-value()',
		].join('\n'),
	});

	t.is(css, '@media print,screen and (min-width: 48em){.a{x:30px}}.b{padding:20px}');
});



// Stylus evaluates a block passed into a user mixin before the mixin runs, outside of any +breakpoint() call, so
// neither the plugin nor the check sees it; a set before calling the mixin covers it, with and without the plugin
test('resolves "auto" in a block passed through a user mixin after a set before the call, exactly like SCSS', t => {
	const
		SCSS = `
			@mixin wrapped(){ @include breakpoint(medium){ @content; } }
			.a { @include set-auto-breakpoint(medium); @include wrapped(){ padding: gutter-value(); } }
			.b { padding: gutter-value(); }
		`,
		STYLUS = [
			'wrapped()',
			'\t+breakpoint(medium)',
			'\t\t{block}',
			'.a',
			'\tset-auto-breakpoint(medium)',
			'\t+wrapped()',
			'\t\tpadding gutter-value()',
			'.b',
			'\tpadding gutter-value()',
		].join('\n'),
		EXPECTED = '@media print,screen and (min-width: 48em){.a{padding:30px}}.b{padding:20px}'
	;

	t.is(assertParity(t, {scss : SCSS, stylus : STYLUS, stylusPlugins : [jigStylusPlugin()]}), EXPECTED);
	t.is(assertParity(t, {scss : SCSS, stylus : STYLUS}), EXPECTED);
});



// the plugin sets the auto breakpoint for a named block only, exactly like SCSS's breakpoint mixin does
test('leaves blocks without a breakpoint to set-auto-breakpoint, exactly like SCSS', t => {
	const css = assertParity(t, {
		stylusPlugins : [jigStylusPlugin()],
		scss : '.a { @include set-auto-breakpoint(medium); @include breakpoint(){ padding: gutter-value(); } }',
		stylus : '.a\n\tset-auto-breakpoint(medium)\n\t+breakpoint()\n\t\tpadding gutter-value()',
	});

	t.is(css, '@media print,screen and (min-width: 48em){.a{padding:30px}}');

	assertParityError(
		t,
		{
			stylusPlugins : [jigStylusPlugin()],
			scss : '.a { @include breakpoint(medium){ x: y; } @include breakpoint(){ x: y; } }',
			stylus : '.a\n\t+breakpoint(medium)\n\t\tx y\n\t+breakpoint()\n\t\tx y',
		},
		/jig:breakpoint \| no breakpoint given and no auto breakpoint set/
	);
});



test('only changes renderers that use it', t => {
	jigStylusPlugin();

	t.throws(
		() => compileStylus('.a\n\t+breakpoint(medium)\n\t\tpadding gutter-value()'),
		{message : /jig:breakpoint \| "auto" resolved to "small" inside \+breakpoint\(medium\)/}
	);
});



test('accepts the Stylus module to hook into, and fails on anything else', t => {
	const css = normalizeCss(compileStylus(
		'.a\n\t+breakpoint(large)\n\t\tpadding gutter-value()',
		{plugins : [jigStylusPlugin({stylus})]}
	));

	t.is(css, '@media print,screen and (min-width: 80em){.a{padding:40px}}');
	t.throws(
		() => jigStylusPlugin({stylus : {}}),
		{message : /jig:stylus-plugin \| the given Stylus module has no evaluator/}
	);
});
