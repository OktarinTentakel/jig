/**
 * ~TESTS: EXAMPLES~
 *
 * Compiles the examples page's stylesheets in every implementation and checks they style the examples alike. The
 * outputs cannot match as strings: Stylus writes a selector's declarations before its nested media queries, Sass in
 * source order. So the comparison works per selector and longhand property, a shorthand counting for every longhand
 * it sets (`padding` for `padding-top` and the other sides): the same declarations, under the same media queries, in
 * the same order. That catches the cascade trap of a property set on both sides of a nested block, which renders
 * differently in Stylus, without tripping over independent properties Stylus merely writes in another order.
 *
 * @file
 **/



//###[ IMPORTS ]########################################################################################################

import test from 'ava';

import {normalizeCss} from './helpers.js';
import {MODES, VARIANTS, compileVariant} from '../tasks/examples.js';



//###[ CONSTANTS ]######################################################################################################

const
	// the shorthands jig and the examples write, with the longhands each one sets
	LONGHANDS_BY_SHORTHAND = {
		'margin' : ['margin-top', 'margin-right', 'margin-bottom', 'margin-left'],
		'padding' : ['padding-top', 'padding-right', 'padding-bottom', 'padding-left'],
		'grid-column' : ['grid-column-start', 'grid-column-end'],
		'grid-row' : ['grid-row-start', 'grid-row-end'],
		'grid-gap' : ['grid-row-gap', 'grid-column-gap'],
		'background' : ['background-color', 'background-image'],
	}
;



//###[ HELPERS ]########################################################################################################

function getLonghands(property){
	return LONGHANDS_BY_SHORTHAND[property] ?? [property];
}



// reads compressed CSS as Dart Sass writes it: rules, optionally inside one level of @media, no strings with braces
function collectDeclarationsByLonghand(css, scopeClass){
	const
		declarationsByLonghand = new Map(),
		tokenPattern = /@media ?([^{]+)\{|([^{}]+)\{([^{}]*)\}|\}/g
	;

	let media = '';

	for( const [, mediaQuery, selectorList, block] of normalizeCss(css).matchAll(tokenPattern) ){
		if( mediaQuery !== undefined ){
			media = mediaQuery.trim();
		} else if( selectorList !== undefined ){
			const
				// rules for the scope element itself (define-vars() writes there) count as one neutral selector
				selectors = selectorList.split(',').map(selector => (
					(selector.trim() === `.${scopeClass}`) ? ':scope' : selector.replace(`.${scopeClass} `, '').trim()
				)),
				declarations = block.split(';').filter(declaration => declaration.trim() !== '')
			;

			selectors.forEach(selector => {
				declarations.forEach(declaration => {
					const
						property = declaration.slice(0, declaration.indexOf(':')).trim(),
						value = declaration.slice(declaration.indexOf(':') + 1).trim()
					;

					getLonghands(property).forEach(longhand => {
						const key = `${selector} | ${longhand}`;

						if( !declarationsByLonghand.has(key) ){
							declarationsByLonghand.set(key, []);
						}
						declarationsByLonghand.get(key).push(`@media ${media || 'all'} -> ${property}: ${value}`);
					});
				});
			});
		} else {
			media = '';
		}
	}

	return Object.fromEntries([...declarationsByLonghand.entries()].sort(([a], [b]) => a.localeCompare(b)));
}



//###[ TESTS ]##########################################################################################################

// values and vars differ in their CSS by design, so the comparison runs per mode; that both modes render the same is
// for the browser to show
MODES.forEach(mode => {
	test(`every implementation styles the examples alike, ${mode.label}`, async t => {
		const
			variants = VARIANTS.filter(variant => variant.modeName === mode.name),
			results = {}
		;

		for( const variant of variants ){
			results[variant.name] = collectDeclarationsByLonghand(
				await compileVariant(variant),
				`implementation-${variant.name}`
			);
		}

		const [reference, ...others] = variants.map(variant => variant.name);

		t.true(Object.keys(results[reference]).length > 0, `the ${reference} examples rendered no declarations`);

		others.forEach(name => {
			t.deepEqual(results[name], results[reference], `${name} styles the examples differently than ${reference}`);
		});
	});
});
