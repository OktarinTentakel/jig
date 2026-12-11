/**
 * ~EXAMPLES PAGE~
 *
 * Controls of the examples page around its frame (frame.html, same origin, so this script reaches into it):
 * - implementation and mode switch (SCSS/Stylus vars or jig's CSS vars), built for A/B comparison: the example in view
 *   stays exactly where it is; the keys 1 to 4 pick the implementation, the page's only shortcuts
 * - frame width: breakpoint presets, fit, and a handle on each side, resizing around the stage's centre; wider than
 *   the stage, the frame is scaled down
 * - column guides behind every grid, measured from its computed tracks, so they are exact in every implementation
 * - source panel with the source of the example in view, for the chosen implementation
 *
 * The theme belongs to site.js; the frame registers with it. Without this script the frame fills the stage and shows
 * every rendering and source itself.
 *
 * @file
 **/



//###[ IMPORTS ]########################################################################################################

import {Theme, readStorage, writeStorage} from './site.js';



//###[ CONSTANTS ]######################################################################################################

const
	STORAGE_KEY_PREFIX = 'jig.examples.',

	// browsers resolve em in media queries against their default font size, never against <html>
	MEDIA_QUERY_EM_PX = 16,

	MIN_FRAME_WIDTH_PX = 240,
	MAX_FRAME_WIDTH_PX = 3840,
	// a handle's arrow keys change the width by this, half of it on each side
	WIDTH_STEP_PX = 10,
	FINE_WIDTH_STEP_PX = 2,

	// how far below the frame's top a reader's eyes are assumed, to pick what stays in place on a change
	READING_LINE_PX = 24,

	// how far beyond the frame element's width the search for its media query width looks, in case a browser counts
	// more than the element itself
	MEDIA_WIDTH_SEARCH_MARGIN_PX = 64,

	ANCHOR_SELECTOR = '.example > .head, .example > .renderings',
	SWITCHED_SELECTOR = '.rendering[data-implementation][data-mode], .source[data-implementation][data-mode]'
;



//###[ HELPERS ]########################################################################################################

function readSetting(key){
	return readStorage(`${STORAGE_KEY_PREFIX}${key}`);
}



function writeSetting(key, value){
	writeStorage(`${STORAGE_KEY_PREFIX}${key}`, value);
}



function clamp(value, min, max){
	return Math.min(Math.max(value, min), max);
}



function isTypingTarget(eTarget){
	return (
		!!eTarget
		&& (eTarget.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(eTarget.tagName))
	);
}



function waitForFrame(){
	return new Promise(resolve => {
		window.requestAnimationFrame(resolve);
	});
}



//###[ EXAMPLES PAGE ]##################################################################################################

class ExamplesPage {

	#eFrame;
	#eStage;
	#eViewport;
	#eHandles;
	#eDragShield;
	#eIntro;
	#eSourcePanel;
	#eReadout;
	#eImplementationButtons;
	#eModeButtons;
	#eWidthButtons;
	#eNavLinks;
	#eGuidesToggle;
	#eSourceToggle;

	#implementationNames;
	#modeNames;
	#presets;
	#implementation = null;
	#mode = null;
	#widthPx = null;
	#frameWidthPx = 0;
	#scale = 1;
	#mediaWidthOffsetPx = 0;
	#isGuidesShown;
	#isSourceShown;
	#shownSourceKey = null;
	#isFrameUpdateScheduled = false;

	constructor(){
		this.#eFrame = document.querySelector('.viewport > .frame');
		this.#eStage = document.querySelector('.workspace > .stage');
		this.#eViewport = document.querySelector('.viewport');
		this.#eHandles = Array.from(document.querySelectorAll('.viewport > .handle'));
		this.#eDragShield = document.querySelector('.stage > .drag-shield');
		this.#eIntro = document.querySelector('.examples-intro');
		this.#eSourcePanel = document.querySelector('.source-panel');
		this.#eReadout = document.querySelector('.width-readout');
		this.#eImplementationButtons = Array.from(document.querySelectorAll('.implementation-switcher > button'));
		this.#eModeButtons = Array.from(document.querySelectorAll('.mode-switcher > button'));
		this.#eWidthButtons = Array.from(document.querySelectorAll('.width-switcher > button'));
		this.#eNavLinks = Array.from(document.querySelectorAll('.section-nav > a'));
		this.#eGuidesToggle = document.querySelector('.guides-toggle');
		this.#eSourceToggle = document.querySelector('.source-toggle');

		this.#implementationNames = this.#eImplementationButtons.map(eButton => eButton.dataset.implementation);
		this.#modeNames = this.#eModeButtons.map(eButton => eButton.dataset.mode);
		this.#presets = this.#eWidthButtons
			.filter(eButton => eButton.dataset.width !== 'fit')
			.map(eButton => ({
				name : eButton.dataset.breakpoint,
				widthPx : parseFloat(eButton.dataset.breakpointWidth),
				presetWidthPx : parseFloat(eButton.dataset.width),
			}))
		;

		const
			storedImplementation = readSetting('implementation'),
			storedMode = readSetting('mode'),
			storedWidth = parseFloat(readSetting('width'))
		;

		this.#implementation = this.#implementationNames.includes(storedImplementation)
			? storedImplementation
			: this.#implementationNames[0]
		;
		this.#mode = this.#modeNames.includes(storedMode) ? storedMode : this.#modeNames[0];
		this.#widthPx = Number.isFinite(storedWidth) ? clamp(storedWidth, MIN_FRAME_WIDTH_PX, MAX_FRAME_WIDTH_PX) : null;
		this.#isGuidesShown = (readSetting('guides') !== 'false');
		this.#isSourceShown = (readSetting('source') === 'true');
		// open until closed, except below the second breakpoint, where it would cover most of the screen, unless the
		// reader opened it before
		const narrowScreenMaxPx = this.#presets[1]?.widthPx ?? 0;
		this.#eIntro.open = (readSetting('intro') === 'open')
			|| ((readSetting('intro') === null) && (window.innerWidth >= narrowScreenMaxPx))
		;

		// shown first, since the width calculation measures the handles and the toolbar's height
		document.querySelectorAll('.examples-toolbar [hidden], .viewport > .handle').forEach(eHidden => {
			eHidden.hidden = false;
		});

		this.#bindControls();
		this.#applyToggles();
		this.#applyWidth();

		// the frame may have loaded before this module ran, and loads again whenever it navigates
		this.#eFrame.addEventListener('load', () => {
			this.#connectFrame();
		});
		if( this.#getFrameDocument()?.readyState === 'complete' ){
			this.#connectFrame();
		}
	}



	//###( IMPLEMENTATION AND MODE )###

	selectImplementation(name){
		if( !this.#implementationNames.includes(name) || (name === this.#implementation) ) return;

		this.#keepInPlace(() => {
			this.#implementation = name;
			writeSetting('implementation', name);
			this.#applyVariant();
		});
	}



	selectMode(name){
		if( !this.#modeNames.includes(name) || (name === this.#mode) ) return;

		this.#keepInPlace(() => {
			this.#mode = name;
			writeSetting('mode', name);
			this.#applyVariant();
		});
	}



	// shows the renderings and sources of the chosen implementation in the chosen mode
	#applyVariant(){
		this.#eImplementationButtons.forEach(eButton => {
			eButton.setAttribute('aria-pressed', `${eButton.dataset.implementation === this.#implementation}`);
		});

		this.#eModeButtons.forEach(eButton => {
			eButton.setAttribute('aria-pressed', `${eButton.dataset.mode === this.#mode}`);
		});

		const eFrameDocument = this.#getFrameDocument();
		if( !eFrameDocument ) return;

		eFrameDocument.querySelectorAll(SWITCHED_SELECTOR).forEach(eElement => {
			eElement.hidden = (
				(eElement.dataset.implementation !== this.#implementation)
				|| (eElement.dataset.mode !== this.#mode)
			);
		});

		this.#updateGuides();
		this.#updateSourcePanel();
	}



	//###( WIDTH )###

	// null fits the frame to the stage
	setWidth(widthPx){
		const normalizedWidthPx = (widthPx === null)
			? null
			: clamp(Math.round(widthPx), MIN_FRAME_WIDTH_PX, MAX_FRAME_WIDTH_PX)
		;

		this.#keepInPlace(() => {
			this.#widthPx = normalizedWidthPx;
			writeSetting('width', normalizedWidthPx ?? '');
			this.#applyWidth();
		});
	}



	stepWidth(deltaPx){
		this.setWidth(this.#frameWidthPx + deltaPx);
	}



	// The frame sits in the middle of the stage, with room for a handle on each side. Wider than that room, it is
	// scaled down, so media queries still see the chosen width. The chosen width is the one the frame's media queries
	// see: the frame element is wider by whatever a browser leaves out of that width (see #measureMediaWidthOffset()).
	#applyWidth(){
		const
			stageWidthPx = this.#eStage.clientWidth,
			stageHeightPx = this.#eStage.clientHeight,
			handlesWidthPx = this.#eHandles.reduce((sumPx, eHandle) => sumPx + eHandle.offsetWidth, 0),
			availableWidthPx = stageWidthPx - handlesWidthPx
		;

		this.#frameWidthPx = this.#widthPx
			?? Math.max(availableWidthPx - this.#mediaWidthOffsetPx, MIN_FRAME_WIDTH_PX)
		;

		const frameElementWidthPx = this.#frameWidthPx + this.#mediaWidthOffsetPx;

		this.#scale = Math.min(1, availableWidthPx / frameElementWidthPx);

		const shownWidthPx = frameElementWidthPx * this.#scale;

		this.#eViewport.style.left = `${(stageWidthPx - shownWidthPx) / 2}px`;
		this.#eViewport.style.width = `${shownWidthPx}px`;
		this.#eFrame.style.width = `${frameElementWidthPx}px`;
		this.#eFrame.style.height = `${stageHeightPx / this.#scale}px`;
		this.#eFrame.style.transform = (this.#scale < 1) ? `scale(${this.#scale})` : '';

		this.#eWidthButtons.forEach(eButton => {
			const isPressed = (eButton.dataset.width === 'fit')
				? (this.#widthPx === null)
				: (parseFloat(eButton.dataset.width) === this.#widthPx)
			;
			eButton.setAttribute('aria-pressed', `${isPressed}`);
		});

		this.#eHandles.forEach(eHandle => {
			eHandle.setAttribute('aria-valuenow', `${this.#frameWidthPx}`);
		});

		this.#renderReadout();
	}



	#renderReadout(){
		const
			breakpoint = this.#presets.filter(preset => preset.widthPx <= this.#frameWidthPx).at(-1),
			widthEm = parseFloat((this.#frameWidthPx / MEDIA_QUERY_EM_PX).toFixed(2)),
			eName = document.createElement('span')
		;

		eName.className = 'name';
		eName.textContent = breakpoint?.name ?? '';

		this.#eReadout.replaceChildren(
			`${this.#frameWidthPx}px · ${widthEm}em · `,
			eName,
			(this.#scale < 1) ? ` · shown at ${Math.round(this.#scale * 100)}%` : ''
		);
	}



	//###( GUIDES AND SOURCE )###

	toggleGuides(){
		this.#isGuidesShown = !this.#isGuidesShown;
		writeSetting('guides', this.#isGuidesShown);
		this.#applyToggles();
	}



	toggleSource(){
		this.#isSourceShown = !this.#isSourceShown;
		writeSetting('source', this.#isSourceShown);

		// the panel takes space from the stage, so the frame width changes with it
		this.#keepInPlace(() => {
			this.#applyToggles();
			this.#applyWidth();
		});
	}



	#applyToggles(){
		this.#eGuidesToggle.setAttribute('aria-pressed', `${this.#isGuidesShown}`);
		this.#eSourceToggle.setAttribute('aria-pressed', `${this.#isSourceShown}`);
		this.#eSourcePanel.hidden = !this.#isSourceShown;

		const eFrameRoot = this.#getFrameDocument()?.documentElement;
		if( eFrameRoot ){
			eFrameRoot.toggleAttribute('data-guides', this.#isGuidesShown);
		}

		this.#updateGuides();
		this.#updateSourcePanel();
	}



	// one span per column track, placed from the grid's computed tracks, gap and padding
	#updateGuides(){
		const
			eFrameDocument = this.#getFrameDocument(),
			frameWindow = this.#eFrame.contentWindow
		;
		if( !this.#isGuidesShown || !eFrameDocument || !frameWindow ) return;

		eFrameDocument.querySelectorAll('.rendering:not([hidden]) .surface').forEach(eSurface => {
			const
				style = frameWindow.getComputedStyle(eSurface),
				trackWidths = style.gridTemplateColumns.split(' ').map(parseFloat).filter(Number.isFinite),
				gapPx = parseFloat(style.columnGap) || 0,
				paddingLeftPx = parseFloat(style.paddingLeft) || 0
			;

			let eGuides = eSurface.querySelector(':scope > .column-guides');
			if( eGuides === null ){
				// a span, not a div: the examples select their tiles with :nth-of-type
				eGuides = eFrameDocument.createElement('span');
				eGuides.className = 'column-guides';
				eGuides.setAttribute('aria-hidden', 'true');
				eSurface.append(eGuides);
			}

			let leftPx = paddingLeftPx;
			eGuides.replaceChildren(...trackWidths.map(trackWidthPx => {
				const eGuide = eFrameDocument.createElement('span');

				eGuide.style.left = `${leftPx}px`;
				eGuide.style.width = `${trackWidthPx}px`;
				leftPx += trackWidthPx + gapPx;

				return eGuide;
			}));
		});
	}



	#updateSourcePanel(){
		const
			eFrameDocument = this.#getFrameDocument(),
			exampleName = this.#getCurrentExampleName()
		;
		if( !this.#isSourceShown || !eFrameDocument || (exampleName === null) ) return;

		const sourceKey = `${exampleName}|${this.#implementation}|${this.#mode}`;
		if( sourceKey === this.#shownSourceKey ) return;

		const eSource = eFrameDocument.querySelector(
			`#${CSS.escape(exampleName)} .source`
			+ `[data-implementation="${CSS.escape(this.#implementation)}"][data-mode="${CSS.escape(this.#mode)}"]`
		);
		if( eSource === null ) return;

		const eCopy = document.importNode(eSource, true);
		eCopy.hidden = false;
		this.#eSourcePanel.replaceChildren(eCopy);
		this.#eSourcePanel.scrollTop = 0;
		this.#shownSourceKey = sourceKey;
	}



	//###( FRAME )###

	#getFrameDocument(){
		try {
			const eFrameDocument = this.#eFrame.contentDocument;
			return (eFrameDocument?.querySelector('.examples-frame') !== null) ? eFrameDocument : null;
		} catch {
			return null;
		}
	}



	#connectFrame(){
		const
			eFrameDocument = this.#getFrameDocument(),
			frameWindow = this.#eFrame.contentWindow
		;
		if( !eFrameDocument ) return;

		eFrameDocument.documentElement.dataset.embedded = '';
		this.#shownSourceKey = null;

		Theme.addRoot(eFrameDocument.documentElement);

		const mediaWidthOffsetPx = this.#measureMediaWidthOffset();
		if( mediaWidthOffsetPx !== this.#mediaWidthOffsetPx ){
			this.#mediaWidthOffsetPx = mediaWidthOffsetPx;
			this.#keepInPlace(() => {
				this.#applyWidth();
			});
		}
		this.#applyVariant();
		this.#applyToggles();
		this.#updateCurrentExample();

		// keys pressed while the frame has focus count as well
		eFrameDocument.addEventListener('keydown', event => {
			this.#onKeydown(event);
		});

		frameWindow.addEventListener('scroll', () => {
			this.#scheduleFrameUpdate();
		}, {passive : true});

		// the frame resizes with every width change, and its grids with it
		frameWindow.addEventListener('resize', () => {
			this.#updateGuides();
		});
	}



	// Browsers disagree on the width media queries see inside a frame with a classic, space-taking scrollbar: Chrome
	// counts the scrollbar, Safari leaves it out, so its breakpoints would switch that much later. Rather than guess,
	// this asks the frame: the widest `min-width` that still matches is the width its media queries see, found by
	// bisection, and the difference to the frame element's width is what the frame has to be wider.
	#measureMediaWidthOffset(){
		const
			frameWindow = this.#eFrame.contentWindow,
			// layout width, unaffected by the scaling transform
			elementWidthPx = this.#eFrame.offsetWidth
		;

		let
			lowPx = 0,
			highPx = elementWidthPx + MEDIA_WIDTH_SEARCH_MARGIN_PX
		;

		while( lowPx < highPx ){
			const middlePx = Math.ceil((lowPx + highPx) / 2);

			if( frameWindow.matchMedia(`(min-width: ${middlePx}px)`).matches ){
				lowPx = middlePx;
			} else {
				highPx = middlePx - 1;
			}
		}

		return elementWidthPx - lowPx;
	}



	#scheduleFrameUpdate(){
		if( this.#isFrameUpdateScheduled ) return;

		this.#isFrameUpdateScheduled = true;
		window.requestAnimationFrame(() => {
			this.#isFrameUpdateScheduled = false;
			this.#updateCurrentExample();
		});
	}



	// the last example whose top has passed the reading line
	#getCurrentExampleName(){
		const eFrameDocument = this.#getFrameDocument();
		if( !eFrameDocument ) return null;

		const eExamples = Array.from(eFrameDocument.querySelectorAll('.example'));

		return (
			eExamples.filter(eExample => eExample.getBoundingClientRect().top <= READING_LINE_PX).at(-1)
			?? eExamples[0]
		)?.id ?? null;
	}



	#updateCurrentExample(){
		const exampleName = this.#getCurrentExampleName();

		this.#eNavLinks.forEach(eLink => {
			eLink.setAttribute('aria-current', `${eLink.dataset.example === exampleName}`);
		});

		this.#updateSourcePanel();
	}



	// Runs a change and scrolls the frame, so the part of an example the reader looks at stays where it was: the
	// first example head or rendering container reaching below the reading line. Their tops are stable reference
	// points, since only their contents switch.
	#keepInPlace(fChange){
		const
			eFrameDocument = this.#getFrameDocument(),
			frameWindow = this.#eFrame.contentWindow,
			eAnchor = eFrameDocument
				? Array.from(eFrameDocument.querySelectorAll(ANCHOR_SELECTOR))
					.find(ePart => ePart.getBoundingClientRect().bottom > READING_LINE_PX)
					?? null
				: null
			,
			anchorTopPx = eAnchor?.getBoundingClientRect().top ?? null
		;

		fChange();

		if( eAnchor === null ) return;

		const fRestore = () => {
			frameWindow.scrollBy({top : eAnchor.getBoundingClientRect().top - anchorTopPx, behavior : 'instant'});
		};

		// layout inside the frame follows a size change of the frame element synchronously in current browsers;
		// one more pass after the next frame covers any that defer it
		fRestore();
		waitForFrame().then(fRestore);
	}



	//###( INPUT )###

	#bindControls(){
		this.#eImplementationButtons.forEach(eButton => {
			eButton.addEventListener('click', () => {
				this.selectImplementation(eButton.dataset.implementation);
			});
		});

		this.#eModeButtons.forEach(eButton => {
			eButton.addEventListener('click', () => {
				this.selectMode(eButton.dataset.mode);
			});
		});

		this.#eWidthButtons.forEach(eButton => {
			eButton.addEventListener('click', () => {
				this.setWidth((eButton.dataset.width === 'fit') ? null : parseFloat(eButton.dataset.width));
			});
		});

		this.#eGuidesToggle.addEventListener('click', () => {
			this.toggleGuides();
		});

		this.#eSourceToggle.addEventListener('click', () => {
			this.toggleSource();
		});

		// the explanation takes height from the stage, so the frame follows its opening and closing
		this.#eIntro.addEventListener('toggle', () => {
			writeSetting('intro', this.#eIntro.open ? 'open' : 'closed');
			this.#keepInPlace(() => {
				this.#applyWidth();
			});
		});

		document.addEventListener('keydown', event => {
			this.#onKeydown(event);
		});

		this.#eHandles.forEach(eHandle => {
			eHandle.addEventListener('pointerdown', event => {
				this.#onHandlePointerDown(event);
			});

			eHandle.addEventListener('keydown', event => {
				this.#onHandleKeydown(event, eHandle);
			});
		});

		// a fitted frame follows the stage
		window.addEventListener('resize', () => {
			this.#keepInPlace(() => {
				this.#applyWidth();
			});
		});
	}



	// the page's only shortcuts: 1 to 4 for the implementations
	#onKeydown(event){
		if( event.altKey || event.ctrlKey || event.metaKey || isTypingTarget(event.target) ) return;

		const implementationIndex = parseInt(event.key, 10) - 1;

		if( (implementationIndex >= 0) && (implementationIndex < this.#implementationNames.length) ){
			this.selectImplementation(this.#implementationNames[implementationIndex]);
			event.preventDefault();
		}
	}



	// arrows move the focused handle's edge, the other edge mirrors it
	#onHandleKeydown(event, eHandle){
		const
			stepPx = event.shiftKey ? FINE_WIDTH_STEP_PX : WIDTH_STEP_PX,
			outwardKey = (eHandle.dataset.edge === 'start') ? 'ArrowLeft' : 'ArrowRight',
			inwardKey = (eHandle.dataset.edge === 'start') ? 'ArrowRight' : 'ArrowLeft'
		;

		if( event.key === outwardKey ){
			this.stepWidth(stepPx);
		} else if( event.key === inwardKey ){
			this.stepWidth(-stepPx);
		} else if( event.key === 'Home' ){
			this.setWidth(MIN_FRAME_WIDTH_PX);
		} else if( event.key === 'End' ){
			this.setWidth(null);
		} else {
			return;
		}

		event.preventDefault();
	}



	// Dragging either handle resizes around the stage's centre, so the width is twice the pointer's distance to it.
	// The shield covers the stage meanwhile, so the pointer never moves into the frame's document, without pointer
	// capture and without switching off the frame's pointer events, which left Chrome unable to scroll the frame.
	#onHandlePointerDown(event){
		if( event.button !== 0 ) return;

		const
			stageRect = this.#eStage.getBoundingClientRect(),
			stageCenterPx = stageRect.left + (stageRect.width / 2)
		;

		this.#eDragShield.hidden = false;
		this.#eViewport.dataset.dragging = '';

		const fMove = moveEvent => {
			this.setWidth(Math.abs(moveEvent.clientX - stageCenterPx) * 2);
		};

		const fEnd = () => {
			window.removeEventListener('pointermove', fMove);
			window.removeEventListener('pointerup', fEnd);
			window.removeEventListener('pointercancel', fEnd);
			window.removeEventListener('blur', fEnd);

			this.#eDragShield.hidden = true;
			delete this.#eViewport.dataset.dragging;
		};

		window.addEventListener('pointermove', fMove);
		window.addEventListener('pointerup', fEnd);
		window.addEventListener('pointercancel', fEnd);
		window.addEventListener('blur', fEnd);

		event.preventDefault();
	}

}



//###[ INIT ]###########################################################################################################

if( document.querySelector('.viewport > .frame') !== null ){
	new ExamplesPage();
}
