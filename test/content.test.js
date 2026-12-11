/**
 * ~TESTS: CONTENT~
 *
 * @file
 **/



//###[ IMPORTS ]########################################################################################################

import test from 'ava';

import {assertParity, assertParityError} from './helpers.js';



//###[ TESTS ]##########################################################################################################

// the max width makes room for the padding at hand, so the content stays at the 1600px max content width everywhere
test('renders a content holder with max width and padding per breakpoint', t => {
	const css = assertParity(t, {
		scss : '.probe { @include content-holder(); }',
		stylus : '.probe\n\tcontent-holder()',
	});

	t.is(css, [
		'.probe{max-width:1640px;padding-left:20px;padding-right:20px}',
		'@media print,screen and (min-width: 48em){.probe{max-width:1680px;padding-left:40px;padding-right:40px}}',
		'@media print,screen and (min-width: 80em){.probe{max-width:1760px;padding-left:80px;padding-right:80px}}',
	].join(''));
});



// the content widths exclude the padding, so only a padded holder adds it, and an unpadded one keeps them exactly
test('renders centered, unpadded content holders with min width', t => {
	const css = assertParity(t, {
		config : {'content' : {'padding' : '10px', 'min-width' : '300px', 'max-width' : '900px'}},
		scss : '.a { @include content-holder($centered:true); } .b { @include content-holder($padded:false); }',
		stylus : '.a\n\tcontent-holder($centered:true)\n.b\n\tcontent-holder($padded:false)',
	});

	t.is(css, [
		'.a{min-width:320px;margin-right:auto;margin-left:auto;max-width:920px;padding-left:10px;padding-right:10px}',
		'.b{min-width:300px;max-width:900px}',
	].join(''));
});



// the padding only starts at medium, so below it, min and max width have none to add
test('renders a content holder whose padding starts at a larger breakpoint', t => {
	const css = assertParity(t, {
		config : {'content' : {'padding' : {'medium' : '20px'}, 'min-width' : '300px', 'max-width' : '900px'}},
		scss : '.probe { @include content-holder(); }',
		stylus : '.probe\n\tcontent-holder()',
	});

	t.is(css, [
		'.probe{min-width:300px;max-width:900px}',
		'@media print,screen and (min-width: 48em){.probe{max-width:940px;padding-left:20px;padding-right:20px}}',
	].join(''));
});



test('returns content paddings, widths and the base font size', t => {
	const css = assertParity(t, {
		scss : `.probe {
			a: content-padding-value($breakpoint:medium);
			b: content-width-value();
			c: content-width-value('min', 0);
			d: base-font-size-value();
		}`,
		stylus : [
			'.probe',
			'\ta content-padding-value($breakpoint:medium)',
			'\tb content-width-value()',
			'\tc content-width-value(\'min\', 0)',
			'\td base-font-size-value()',
		].join('\n'),
	});

	t.is(css, '.probe{a:40px;b:1600px;c:0;d:16px}');
});



test('fails on a missing content padding', t => {
	assertParityError(
		t,
		{
			config : {'content' : {'max-width' : '900px'}},
			scss : '.probe { a: content-padding-value(small); }',
			stylus : '.probe\n\ta content-padding-value(small)',
		},
		/jig:content-padding-value \| no content padding for breakpoint "small"/
	);
});



test('renders a content holder without padding, its widths then holding the content alone', t => {
	const css = assertParity(t, {
		config : {'content' : {'min-width' : '300px', 'max-width' : '1000px'}},
		scss : '.probe { @include content-holder(); }',
		stylus : '.probe\n\tcontent-holder()',
	});

	t.is(css, '.probe{min-width:300px;max-width:1000px}');
});
