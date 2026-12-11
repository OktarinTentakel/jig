/**
 * ~TESTS: STYLUS DEPENDENCIES~
 *
 * Build tools ask Stylus for a stylesheet's dependencies (renderer.deps()), Vite for every Stylus file it compiles, to
 * know what to watch. Stylus' dependency resolver follows every call into the body of the function or mixin called,
 * without evaluating conditions and without remembering where it has been, so a jig function or mixin calling itself,
 * directly or through another one, sends it into an endless loop, and the build fails with "Maximum call stack size
 * exceeded". The resolver only follows calls in statements, assignments and conditions, never in property values, so
 * the probe calls every function in an assignment, and the test checks that the resolver entered every public one.
 *
 * @file
 **/



//###[ IMPORTS ]########################################################################################################

import fs from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

import test from 'ava';
import stylus from 'stylus';



//###[ CONSTANTS ]######################################################################################################

const
	ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'),
	STYLUS_DIR = path.join(ROOT_DIR, 'source', 'stylus'),
	EXAMPLES_DIR = path.join(ROOT_DIR, 'docs', 'examples'),

	// internal to Stylus, but the only way to see which definitions the resolver enters
	DepsResolver = createRequire(import.meta.url)('stylus/lib/visitor/deps-resolver'),

	// the mixins, called as statements inside a selector, the way stylesheets use them
	MIXIN_CALLS = [
		'+breakpoint(medium)\n\t\tdisplay none',
		'set-auto-breakpoint(large)',
		'+breakpoint()\n\t\tdisplay none',
		'reset-auto-breakpoint()',
		'+breakpoint(small down, large up)\n\t\tdisplay none',
		'+overwrite-breakpoint()\n\t\tdisplay none',
		'content-holder()',
		'grid-container()',
		'grid-item(6)',
		'grid-item-align(center, center)',
		`property-for-breakpoints(padding, {'small' : 1px, 'large' : 2px})`,
		`properties-for-breakpoints({'padding' : {'small' : 1px, 'large' : 2px}})`,
		'spacing-based-property(margin-top, sm)',
		`spacing-based-properties({'margin-top' : sm})`,
		'overwrite-breakpoint-for-property(padding, 0)',
		`overwrite-breakpoint-for-properties({'padding' : 0})`,
	],

	// the functions, each in an assignment of its own, since calls in property values are not followed
	FUNCTION_CALLS = [
		'gutter-value()',
		'gutter-var()',
		'content-padding-value()',
		'content-padding-var()',
		'content-width-value()',
		'base-font-size-value()',
		'spacing-value(md)',
		'spacing-var(md)',
		`breakpoint-value({'small' : 1px}, small)`,
		`first-breakpoint-value({'small' : 1px})`,
		'var-reference(gutter, 1px)',
		'get-auto-breakpoint()',
		'is-named-breakpoint(small)',
		'build-breakpoint-query(medium)',
		'build-breakpoint-range(1px, 2px)',
		`hash-next({'a' : 1}, a)`,
		`hash-get-deep({'a' : {'b' : 1}}, a, b)`,
		'str-join(a b)',
		'strip-unit(1px)',
		'to-em(16px, 16px)',
		'to-rem(16px)',
		'to-str(a)',
	],

	// the plain Stylus examples and the plugin's, whose dependencies are the same files plus the plain defines
	EXAMPLE_IMPLEMENTATIONS = ['stylus', 'stylus-plugin'],
	EXAMPLE_ENTRIES = ['main.styl', 'main-vars.styl'],

	// one example each entry imports, values or vars, proving the resolver went through the imports
	EXAMPLE_DEPENDENCY_PATTERN = /[\\/]examples(-vars)?[\\/]basic-grid\.styl$/
;



//###[ HELPERS ]########################################################################################################

function resolveDependencies(source, filename){
	return stylus(source)
		.set('paths', [STYLUS_DIR])
		.set('filename', filename)
		.deps()
	;
}



// resolves the dependencies and returns the names of the definitions the resolver entered on the way
function resolveEnteredDefinitions(source, filename){
	const
		fVisitCall = DepsResolver.prototype.visitCall,
		enteredNames = new Set()
	;

	DepsResolver.prototype.visitCall = function(call){
		if( call.name in this.functions ){
			enteredNames.add(call.name);
		}

		return fVisitCall.call(this, call);
	};

	try {
		resolveDependencies(source, filename);
	} finally {
		DepsResolver.prototype.visitCall = fVisitCall;
	}

	return enteredNames;
}



// every function and mixin defined at the top level of jig's Stylus sources, without the internal jig--- ones
function readPublicNames(){
	const jigDir = path.join(STYLUS_DIR, 'jig');

	return fs.readdirSync(jigDir)
		.filter(file => file.endsWith('.styl'))
		.flatMap(file => Array.from(
			fs.readFileSync(path.join(jigDir, file), 'utf8').matchAll(/^([a-z][a-z0-9-]*)\(/gm),
			match => match[1]
		))
		.filter(name => !name.startsWith('jig---'))
	;
}



//###[ TESTS ]##########################################################################################################

test('every public function and mixin of jig can be resolved for dependencies', t => {
	const probe = [
		`@require 'jig'`,
		'.probe',
		...MIXIN_CALLS.map(call => `\t${call}`),
		...FUNCTION_CALLS.map(call => `\t$value = ${call}`),
		':root',
		'\tdefine-vars()',
	].join('\n');

	const enteredNames = resolveEnteredDefinitions(probe, path.join(ROOT_DIR, 'probe.styl'));

	t.deepEqual(
		readPublicNames().filter(name => !enteredNames.has(name)),
		[],
		'the resolver entered every public function and mixin'
	);
});



test('the examples\' stylesheets can be resolved for dependencies', t => {
	for( const implementation of EXAMPLE_IMPLEMENTATIONS ){
		for( const entry of EXAMPLE_ENTRIES ){
			const filename = path.join(EXAMPLES_DIR, implementation, entry);
			let dependencies = [];

			const isResolved = t.notThrows(() => {
				dependencies = resolveDependencies(fs.readFileSync(filename, 'utf8'), filename);
			}, `${implementation}/${entry}`);
			if( !isResolved ) continue;

			t.true(
				dependencies.some(dependency => EXAMPLE_DEPENDENCY_PATTERN.test(dependency)),
				`${implementation}/${entry} lists its examples`
			);
		}
	}
});
