/**
 * ~PLUGIN FILE INTRO~
 *
 * Shows each stylesheet module's intro at the top of its namespace page. Every module opens with a file banner, a
 * `///` doc block in the intro format: `~TITLE~`, the intro text and `@file`. jsdoc would list such `@file` blocks
 * below the readme on the index page, title included, far from the module they introduce, so this plugin drops the
 * title line and hands the intro to the module's own namespace (the one named without a colon, like `Breakpoints`)
 * in the same file. A module without such a namespace, like globals, keeps its intro in the source only.
 *
 * Must stand before `plugins/markdown` in the config: the title is removed from the raw description, before markdown
 * turns it into HTML.
 *
 * @file
 **/



const TITLE = /^~[^~\n]+~\s*/;



function getFileKey(doclet){
	return `${doclet.meta?.path ?? ''}/${doclet.meta?.filename ?? ''}`;
}



function isModuleNamespace(doclet){
	return (doclet.kind === 'namespace')
		&& !doclet.undocumented
		&& !doclet.memberof
		&& !doclet.longname.includes(':')
	;
}



exports.handlers = {
	newDoclet(e){
		if( (e.doclet.kind === 'file') && e.doclet.description ){
			e.doclet.description = e.doclet.description.replace(TITLE, '');
		}
	},

	parseComplete(e){
		const namespacesByFile = new Map();

		e.doclets
			.filter(isModuleNamespace)
			.forEach(doclet => {
				const fileKey = getFileKey(doclet);

				if( !namespacesByFile.has(fileKey) ){
					namespacesByFile.set(fileKey, doclet);
				}
			})
		;

		e.doclets
			.filter(doclet => doclet.kind === 'file')
			.forEach(doclet => {
				const namespace = namespacesByFile.get(getFileKey(doclet));

				if( namespace && doclet.description ){
					if( namespace.description ){
						throw new Error(
							`jsdoc/file-intro:parseComplete | namespace "${namespace.longname}" in ${doclet.meta.filename}`
							+ ' has a description of its own, move it into the file banner'
						);
					}

					namespace.description = doclet.description;
				}

				// pruned by the template, so the index page shows the readme only
				doclet.undocumented = true;
			})
		;
	},
};
