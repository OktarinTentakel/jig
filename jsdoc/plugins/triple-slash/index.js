/**
 * ~PLUGIN TRIPLE SLASH~
 *
 * Reads doc blocks written as runs of `///` lines. SCSS and Stylus write `/** … *\/` comments into the CSS whenever
 * it is not compressed, but never `//` comments, so jig documents its stylesheets with `///` and this plugin turns
 * every run of them back into a classic doc block before jsdoc parses the file.
 *
 *     ///
 *     /// Returns the gutter.
 *     ///
 *     /// @returns {Number} the gutter
 *     ///
 *
 * becomes, line for line:
 *
 *     /**
 *      * Returns the gutter.
 *      *
 *      * @returns {Number} the gutter
 *      *\/
 *
 * The empty first and last `///` lines become the opening and closing lines. A run with text on its first or last
 * line still works, the text then shares the line with `/**` or `*\/`.
 *
 * Every other line (the stylesheet code jsdoc cannot parse) becomes an empty line. jsdoc's own
 * `plugins/commentsOnly` would glue the comments together instead, so this plugin replaces it, and the line numbers
 * in the reference match the real file.
 *
 * @file
 **/



const DOC_LINE = /^([ \t]*)\/\/\/(?!\/)[ ]?(.*)$/;



function toDocBlock(indent, texts){
	return texts.map((text, i) => {
		const
			isFirst = (i === 0),
			isLast = (i === (texts.length - 1))
		;

		if( isLast && !isFirst && (text === '') ){
			return `${indent} */`;
		}

		const
			opening = isFirst ? '/**' : ' *',
			closing = isLast ? ' */' : ''
		;

		return `${indent}${opening}${(text === '') ? '' : ` ${text}`}${closing}`;
	});
}



exports.handlers = {
	beforeParse(e){
		const
			lines = e.source.split('\n'),
			result = []
		;

		let
			runIndent = null,
			runTexts = []
		;

		const closeRun = () => {
			if( runIndent !== null ){
				result.push(...toDocBlock(runIndent, runTexts));
			}

			runIndent = null;
			runTexts = [];
		};

		lines.forEach(line => {
			const match = line.match(DOC_LINE);

			if( match ){
				if( runIndent === null ){
					runIndent = match[1];
				}

				runTexts.push(match[2]);
			} else {
				closeRun();
				result.push('');
			}
		});

		closeRun();

		e.source = result.join('\n');
	},
};
