/**
 * ~STYLUS PLUGIN~
 *
 * Makes "auto" values inside `+breakpoint(…)` blocks work in Stylus just like in SCSS.
 *
 * Stylus evaluates a block before calling the block mixin around it, so jig's breakpoint mixin is too late to set the
 * auto breakpoint for its block. This plugin hooks into Stylus' evaluator and handles the auto breakpoint around every
 * `+breakpoint(…)` call, by the same rule as SCSS: a call with a single named breakpoint resolves "auto" to it, any
 * other keeps the surrounding auto breakpoint; a `set-auto-breakpoint()` applies to the very next call, at any depth,
 * which uses it up (a call without a name renders the breakpoint set); a set no call used up ends with the call it
 * was made in; once done, every call restores what it found, so "auto" values after a nested block still belong to
 * the outer one. jig's own check in the breakpoint mixin still catches what does not fit.
 *
 *     import stylus from 'stylus';
 *     import {jigStylusPlugin} from '@oktarintentakel/jig/stylus-plugin';
 *
 *     stylus(source).use(jigStylusPlugin()).render();
 *
 * The hook patches the evaluator of the given Stylus module once and only acts for renderers using the plugin. Pass
 * your Stylus module as `{stylus}`, if the plugin might resolve a different copy than your build uses.
 *
 * @file
 **/



//###[ CONSTANTS ]######################################################################################################

const
	// renderer option the hook checks, so renderers without the plugin keep Stylus' own behaviour
	OPTION = 'jig auto breakpoints',
	// marks a patched evaluator across copies of this file, so the hook never wraps itself
	PATCHED = Symbol.for('jig.stylus-plugin.patched'),
	BREAKPOINT_MIXIN = 'breakpoint',
	AUTO_BREAKPOINT_VARIABLE = '$jig---auto-breakpoint',
	IS_AUTO_BREAKPOINT_SET_VARIABLE = '$jig---is-auto-breakpoint-set',
	AUTO_BREAKPOINT_BEFORE_SET_VARIABLE = '$jig---auto-breakpoint-before-set',
	IS_STYLUS_PLUGIN_ACTIVE_VARIABLE = '$jig---is-stylus-plugin-active',
	BREAKPOINT_CONFIG_VARIABLE = '$jig---breakpoint-config'
;



//###[ HELPERS ]########################################################################################################

// the breakpoint name of a call's single definition (`medium`, `'medium'`, `medium only`), or null
function getSingleBreakpointName(evaluator, call){
	const definitions = call.args?.nodes ?? [];
	if( definitions.length !== 1 ) return null;

	const first = definitions[0]?.nodes?.[0] ?? definitions[0];
	if( !first ) return null;

	// variables hold the name, so the first part gets evaluated on a copy, leaving the call untouched
	const value = evaluator.visit(first.clone()).first;

	if( value.nodeName === 'ident' ) return `${value.name}`;
	if( value.nodeName === 'string' ) return `${value.val}`;

	return null;
}



function isNamedBreakpoint(evaluator, name){
	const breakpointConfig = evaluator.lookup(BREAKPOINT_CONFIG_VARIABLE)?.first;

	return !!breakpointConfig?.vals && Object.hasOwn(breakpointConfig.vals, name);
}



// the value of a global jig variable, as the expression node Stylus keeps
function lookupVariable(evaluator, name){
	return evaluator.lookup(name) ?? null;
}



// sets a global jig variable to an expression node, or to a plain string, boolean or null
function setVariable(evaluator, nodes, name, value){
	let expression = value;

	if( !(value instanceof nodes.Node) ){
		expression = new nodes.Expression();

		if( value === null ){
			expression.push(nodes.null);
		} else if( typeof value === 'boolean' ){
			expression.push(new nodes.Boolean(value));
		} else {
			expression.push(new nodes.String(`${value}`));
		}
	}

	evaluator.global.scope.add(new nodes.Ident(name, expression));
}



function isAutoBreakpointSet(evaluator){
	return !!lookupVariable(evaluator, IS_AUTO_BREAKPOINT_SET_VARIABLE)?.toBoolean?.().isTrue;
}



// forgets a pending set-auto-breakpoint(), once a call used it up or the block it was made in is done
function clearSet(evaluator, nodes){
	setVariable(evaluator, nodes, IS_AUTO_BREAKPOINT_SET_VARIABLE, false);
	setVariable(evaluator, nodes, AUTO_BREAKPOINT_BEFORE_SET_VARIABLE, null);
}



function patchEvaluator(stylus){
	const evaluatorPrototype = stylus?.Evaluator?.prototype;

	if( !evaluatorPrototype || (typeof evaluatorPrototype.visitCall !== 'function') ){
		throw new Error('jig:stylus-plugin | the given Stylus module has no evaluator to hook into');
	}

	if( evaluatorPrototype[PATCHED] ) return;

	const visitCall = evaluatorPrototype.visitCall;

	evaluatorPrototype.visitCall = function(call){
		if(
			!this.options?.[OPTION]
			|| (call.name !== BREAKPOINT_MIXIN)
			|| !call.block
		){
			return visitCall.call(this, call);
		}

		const
			evaluator = this,
			nodes = stylus.nodes,
			definitions = call.args?.nodes ?? [],
			isSet = isAutoBreakpointSet(evaluator),
			setBreakpoint = isSet ? `${lookupVariable(evaluator, AUTO_BREAKPOINT_VARIABLE)?.first?.string ?? ''}` : '',
			// Stylus passes `+breakpoint()` as one empty argument expression
			emptyArgument = definitions.find(definition => (definition.nodes ?? []).length === 0) ?? null,
			isWithoutName = definitions.every(definition => (definition.nodes ?? []).length === 0),
			// a call without a name renders a set right before it, by getting its breakpoint as the argument; the
			// name is removed again afterwards, since the same call may run again, e.g. inside a mixin
			isNameAdded = isWithoutName && (emptyArgument !== null) && (setBreakpoint !== ''),
			previous = (isSet
				? lookupVariable(evaluator, AUTO_BREAKPOINT_BEFORE_SET_VARIABLE)
				: lookupVariable(evaluator, AUTO_BREAKPOINT_VARIABLE)
			)?.clone() ?? null
		;

		if( isNameAdded ){
			emptyArgument.push(new nodes.String(setBreakpoint));
		}

		// tells the mixin that "auto" resolves right in every block, so it checks each block's values where they are
		setVariable(evaluator, nodes, IS_STYLUS_PLUGIN_ACTIVE_VARIABLE, true);

		// the set is used up by this call; definitions without a name keep the auto breakpoint in effect now
		if( isSet ){
			clearSet(evaluator, nodes);
		}
		const autoBreakpointInside = lookupVariable(evaluator, AUTO_BREAKPOINT_VARIABLE)?.clone() ?? null;

		// one definition: a named one resolves "auto" to its own name, even after a set for another one, like in
		// SCSS; a set made inside the block and used up by no call ends with it
		function visitDefinition(){
			const name = getSingleBreakpointName(evaluator, call);

			if( (name !== null) && isNamedBreakpoint(evaluator, name) ){
				setVariable(evaluator, nodes, AUTO_BREAKPOINT_VARIABLE, name);
			} else if( autoBreakpointInside !== null ){
				setVariable(evaluator, nodes, AUTO_BREAKPOINT_VARIABLE, autoBreakpointInside.clone());
			}

			try {
				return visitCall.call(evaluator, call);
			} finally {
				clearSet(evaluator, nodes);
			}
		}

		try {
			if( definitions.length <= 1 ) return visitDefinition();

			// several definitions: Stylus would evaluate the block once for all of them, so it gets one call per
			// definition, each with its own auto breakpoint, which is what SCSS renders as well; each call gets a
			// fresh copy of the block, since Stylus evaluates a block in place, and the calls run last to first,
			// since each one inserts its output at the same position, before the one of the previous call
			const block = call.block;
			let result = null;
			try {
				for( const definition of [...definitions].reverse() ){
					call.args.nodes = [definition];
					call.block = block.clone();
					result = visitDefinition();
				}
			} finally {
				call.args.nodes = definitions;
				call.block = block;
			}

			return result;
		} finally {
			if( isNameAdded ){
				emptyArgument.nodes.pop();
			}

			if( previous !== null ){
				setVariable(evaluator, nodes, AUTO_BREAKPOINT_VARIABLE, previous);
			}
		}
	};

	evaluatorPrototype[PATCHED] = true;
}



//###[ EXPORTS ]########################################################################################################

/**
 * Creates the jig Stylus plugin, which sets the auto breakpoint before Stylus evaluates a `+breakpoint(…)` block.
 *
 * @param {Object} [options]
 * @param {Object} [options.stylus=require('stylus')] - the Stylus module your build renders with
 * @throws {Error} if the Stylus module has no evaluator to hook into
 * @returns {Function} the plugin, for `renderer.use()`
 *
 * @example
 * stylus(source).use(jigStylusPlugin()).render();
 * stylus(source).use(jigStylusPlugin({stylus : myStylus})).render();
 */
exports.jigStylusPlugin = function({stylus=require('stylus')}={}){
	patchEvaluator(stylus);

	return renderer => {
		renderer.set(OPTION, true);
	};
};
