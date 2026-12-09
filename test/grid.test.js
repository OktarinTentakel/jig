/**
 * ~TESTS: GRID~
 *
 * @file
 **/



//###[ IMPORTS ]########################################################################################################

import test from 'ava';

import {assertParity, assertParityError} from './helpers.js';



//###[ TESTS ]##########################################################################################################

test('renders a grid container with gutters per breakpoint', t => {
	const css = assertParity(t, {
		scss : '.probe { @include grid-container(); }',
		stylus : '.probe\n\tgrid-container()',
	});

	t.is(css, [
		// plain values come first, values per breakpoint after them
		'.probe{display:grid;grid-auto-flow:row;grid-template-columns:repeat(12, 1fr);',
		'grid-row-gap:20px;grid-column-gap:20px}',
		'@media print,screen and (min-width: 48em){.probe{grid-column-gap:30px}}',
		'@media print,screen and (min-width: 80em){.probe{grid-column-gap:40px}}',
	].join(''));
});



test('places grid items by span, start, end and rows', t => {
	const css = assertParity(t, {
		scss : `
			.a { @include grid-item(); }
			.b { @include grid-item(6); }
			.c { @include grid-item(6, 6); }
			.d { @include grid-item($start:2, $end:10); }
			.e { @include grid-item(4, $row-span:2); }
			.f { @include grid-item(4, $row-start:0, $row-end:3); }
		`,
		stylus : [
			'.a\n\tgrid-item()',
			'.b\n\tgrid-item(6)',
			'.c\n\tgrid-item(6, 6)',
			'.d\n\tgrid-item($start:2, $end:10)',
			'.e\n\tgrid-item(4, $row-span:2)',
			'.f\n\tgrid-item(4, $row-start:0, $row-end:3)',
		].join('\n'),
	});

	t.is(css, [
		'.a{grid-column-end:span 12}',
		'.b{grid-column-end:span 6}',
		'.c{grid-column-end:span 6;grid-column-start:7}',
		'.d{grid-column-start:3;grid-column-end:11}',
		'.e{grid-column-end:span 4;grid-row-end:span 2}',
		'.f{grid-column-end:span 4;grid-row-start:1;grid-row-end:4}',
	].join(''));
});



test('aligns grid items with native and friendly values', t => {
	const css = assertParity(t, {
		scss : `
			.a { @include grid-item-align(left, bottom); }
			.b { @include grid-item-align(middle, full); }
			.c { @include grid-item-align($vertical:center); }
		`,
		stylus : [
			'.a\n\tgrid-item-align(left, bottom)',
			'.b\n\tgrid-item-align(middle, full)',
			'.c\n\tgrid-item-align($vertical:center)',
		].join('\n'),
	});

	t.is(css, '.a{justify-self:start;align-self:end}.b{justify-self:center;align-self:stretch}.c{align-self:center}');
});



test('returns gutters per direction and breakpoint', t => {
	const css = assertParity(t, {
		scss : `.probe {
			a: gutter-value($breakpoint:small);
			b: gutter-value($breakpoint:large);
			c: gutter-value('vertical', large);
			d: gutter-value($breakpoint:medium) * -0.5;
		}`,
		stylus : [
			'.probe',
			'\ta gutter-value($breakpoint:small)',
			'\tb gutter-value($breakpoint:large)',
			'\tc gutter-value(\'vertical\', large)',
			'\td gutter-value($breakpoint:medium) * -0.5',
		].join('\n'),
	});

	t.is(css, '.probe{a:20px;b:40px;c:20px;d:-15px}');
});



test('fails on an unknown gutter direction', t => {
	assertParityError(
		t,
		{scss : '.probe { a: gutter-value(diagonal, small); }', stylus : '.probe\n\ta gutter-value(diagonal, small)'},
		/jig:gutter-value \| no gutter for direction "diagonal"/
	);
});
