/**
 * ~TESTS: UTIL~
 *
 * @file
 **/



//###[ IMPORTS ]########################################################################################################

import test from 'ava';

import {assertParity} from './helpers.js';



//###[ TESTS ]##########################################################################################################

test('strips units', t => {
	const css = assertParity(t, {
		scss : '.probe { a: strip-unit(16px); b: strip-unit(2.5rem); c: strip-unit(3); }',
		stylus : '.probe\n\ta strip-unit(16px)\n\tb strip-unit(2.5rem)\n\tc strip-unit(3)',
	});

	t.is(css, '.probe{a:16;b:2.5;c:3}');
});



test('converts to rem against px, % and rem bases, keeps em as rem', t => {
	const css = assertParity(t, {
		scss : `.probe {
			a: to-rem(32px);
			b: to-rem((10px, 20px, 40px), 20px);
			c: to-rem(24px, 50%);
			d: to-rem(16px, 2rem);
			e: to-rem(1.5em);
			f: to-rem(0);
		}`,
		stylus : [
			'.probe',
			'\ta to-rem(32px)',
			'\tb to-rem((10px 20px 40px), 20px)',
			'\tc to-rem(24px, 50%)',
			'\td to-rem(16px, 2rem)',
			'\te to-rem(1.5em)',
			'\tf to-rem(0)',
		].join('\n'),
	});

	t.is(css, '.probe{a:2rem;b:.5rem 1rem 2rem;c:3rem;d:.5rem;e:1.5rem;f:0}');
});



test('converts to em', t => {
	const css = assertParity(t, {
		scss : '.probe { a: to-em(32px, 16px); b: to-em((10px, 20px), 20px); c: to-em(0, 16px); }',
		stylus : '.probe\n\ta to-em(32px, 16px)\n\tb to-em((10px 20px), 20px)\n\tc to-em(0, 16px)',
	});

	t.is(css, '.probe{a:2em;b:.5em 1em;c:0}');
});



test('joins strings, skips nulls and drops exactly the trailing glue', t => {
	const css = assertParity(t, {
		scss : `.probe {
			a: str-join(['fo', 'ar'], 'ob');
			b: '[#{str-join(['(min-width: 48em)', null, '(max-width: 79em)'], ' and ')}]';
			c: '[#{str-join(['x'], ' and ')}]';
			d: '[#{str-join([null], ' and ')}]';
		}`,
		stylus : [
			'.probe',
			'\ta str-join((\'fo\' \'ar\'), \'ob\')',
			'\tb \'[\' + str-join((\'(min-width: 48em)\' null \'(max-width: 79em)\'), \' and \') + \']\'',
			'\tc \'[\' + str-join((\'x\'), \' and \') + \']\'',
			'\td \'[\' + str-join((null), \' and \') + \']\'',
		].join('\n'),
	});

	t.is(css, '.probe{a:"foobar";b:"[(min-width: 48em) and (max-width: 79em)]";c:"[x]";d:"[]"}');
});



test('finds the next value in a map', t => {
	const css = assertParity(t, {
		scss : `
			$map: ('small' : 0, 'medium' : 768px, 'large' : 1280px);
			.probe {
				a: map-next($map, 'small');
				b: map-next($map, 'medium');
				c: map-next($map, 'large') == null;
				d: map-next($map, 'unknown') == null;
			}
		`,
		stylus : [
			'$map = {\'small\' : 0, \'medium\' : 768px, \'large\' : 1280px}',
			'.probe',
			'\ta hash-next($map, \'small\')',
			'\tb hash-next($map, \'medium\')',
			'\tc hash-next($map, \'large\') == null',
			'\td hash-next($map, \'unknown\') == null',
		].join('\n'),
	});

	t.is(css, '.probe{a:768px;b:1280px;c:true;d:true}');
});
