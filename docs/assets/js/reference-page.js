/**
 * ~REFERENCE PAGE~
 *
 * The jsdoc references in a frame (same origin, so this script reaches into it):
 * - the implementation switcher keeps the page in view, if the other reference has it (source pages are named after
 *   their files, which differ by extension), and falls back to the reference's home page otherwise
 * - the page's hash mirrors the frame, `#<reference>/<page>` (e.g. `#stylus/Grid_grid-item.html`), so reloads and
 *   links land on the same page; the intro links into the reference that way
 * - the frame follows the site's theme
 *
 * Without this script, the switcher's links load the references into the frame on their own.
 *
 * @file
 **/



//###[ IMPORTS ]########################################################################################################

import {Theme, readStorage, writeStorage} from './site.js';



//###[ CONSTANTS ]######################################################################################################

const
	REFERENCE_STORAGE_KEY = 'jig.reference.implementation',
	HOME_PAGE = 'index.html'
;



//###[ REFERENCE PAGE ]#################################################################################################

class ReferencePage {

	#eFrame;
	#eLinks;
	#eStandaloneLink;

	#referenceNames;
	#documentationUrl;

	constructor(){
		this.#eFrame = document.querySelector('.reference-frame');
		this.#eLinks = Array.from(document.querySelectorAll('.implementation-switcher > a'));
		this.#eStandaloneLink = document.querySelector('.standalone-link');

		this.#referenceNames = this.#eLinks.map(eLink => eLink.dataset.reference);
		// every reference lives in a folder of its own under docs/documentation/
		this.#documentationUrl = new URL('./', new URL(this.#eLinks[0].href)).href.replace(/[^/]+\/$/, '');

		const
			{referenceName, page} = this.#parseHash(),
			storedReferenceName = readStorage(REFERENCE_STORAGE_KEY),
			initialReferenceName = referenceName
				?? (this.#referenceNames.includes(storedReferenceName) ? storedReferenceName : this.#referenceNames[0])
		;

		this.#eLinks.forEach(eLink => {
			eLink.addEventListener('click', event => {
				event.preventDefault();
				this.selectReference(eLink.dataset.reference);
			});
		});

		this.#eFrame.addEventListener('load', () => {
			this.#connectFrame();
		});

		window.addEventListener('hashchange', () => {
			const {referenceName : hashReferenceName, page : hashPage} = this.#parseHash();

			if( hashReferenceName !== null ){
				this.#show(hashReferenceName, hashPage);
			}
		});

		this.#show(initialReferenceName, page);
	}



	// the same page in another reference, if it has it
	async selectReference(referenceName){
		const
			{page} = this.#readFrameLocation(),
			url = this.#buildUrl(referenceName, page)
		;

		let hasPage = false;
		try {
			hasPage = (await fetch(url, {method : 'HEAD'})).ok;
		} catch {
			// offline or blocked: the home page is always there
		}

		this.#show(referenceName, hasPage ? page : HOME_PAGE);
	}



	#show(referenceName, page){
		const
			normalizedReferenceName = this.#referenceNames.includes(referenceName) ? referenceName : this.#referenceNames[0],
			url = this.#buildUrl(normalizedReferenceName, page ?? HOME_PAGE)
		;

		writeStorage(REFERENCE_STORAGE_KEY, normalizedReferenceName);

		if( this.#eFrame.contentWindow?.location.href !== url ){
			this.#eFrame.contentWindow.location.replace(url);
		}

		this.#markReference(normalizedReferenceName);
	}



	#connectFrame(){
		const {referenceName, page} = this.#readFrameLocation();
		if( referenceName === null ) return;

		try {
			const eFrameRoot = this.#eFrame.contentDocument.documentElement;
			eFrameRoot.dataset.embedded = '';
			Theme.addRoot(eFrameRoot);
		} catch {
			// not a reference page, nothing to style
		}

		this.#markReference(referenceName);
		this.#eStandaloneLink.href = this.#eFrame.contentWindow.location.href;
		window.history.replaceState(null, '', `#${referenceName}/${page}`);
	}



	#markReference(referenceName){
		this.#eLinks.forEach(eLink => {
			eLink.setAttribute('aria-current', `${eLink.dataset.reference === referenceName}`);
		});
	}



	#buildUrl(referenceName, page){
		return `${this.#documentationUrl}${referenceName}/${page}`;
	}



	// `#stylus/Grid_grid-item.html#grid-item` → the reference and the page with its own anchor
	#parseHash(){
		const
			hash = decodeURIComponent(window.location.hash.slice(1)),
			slashIndex = hash.indexOf('/'),
			referenceName = (slashIndex > 0) ? hash.slice(0, slashIndex) : hash
		;

		if( !this.#referenceNames.includes(referenceName) ) return {referenceName : null, page : null};

		return {
			referenceName,
			page : ((slashIndex > 0) && (hash.length > slashIndex + 1)) ? hash.slice(slashIndex + 1) : HOME_PAGE,
		};
	}



	#readFrameLocation(){
		let href = '';
		try {
			href = this.#eFrame.contentWindow.location.href;
		} catch {
			return {referenceName : null, page : HOME_PAGE};
		}

		if( !href.startsWith(this.#documentationUrl) ) return {referenceName : null, page : HOME_PAGE};

		const
			path = href.slice(this.#documentationUrl.length),
			slashIndex = path.indexOf('/')
		;

		return {
			referenceName : path.slice(0, slashIndex),
			page : path.slice(slashIndex + 1) || HOME_PAGE,
		};
	}

}



//###[ INIT ]###########################################################################################################

if( document.querySelector('.reference-frame') !== null ){
	new ReferencePage();
}
