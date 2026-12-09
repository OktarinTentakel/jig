/**
 * ~PLUGIN PREPROCESSOR MIXIN~
 *
 * Adds the @preprocessormixin tag, which marks a documented function as a Sass or Stylus mixin. jsdoc's own @mixin
 * means something else (an object mixed into others) and drops the parameter table, so mixins stay `@function` for
 * jsdoc and get this flag, which the template shows as a badge.
 *
 * @file
 **/



exports.defineTags = function(dictionary){
	dictionary.defineTag('preprocessormixin', {
		mustNotHaveValue : true,
		onTagged(doclet){
			doclet.isPreprocessorMixin = true;
		},
	});
};
