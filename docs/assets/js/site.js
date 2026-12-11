/**
 * ~SITE~
 *
 * What every page of the site shares: the theme (auto, light, dark), remembered in localStorage as `jig.site.theme`
 * and switched by the header's theme switch. The page scripts register their same-origin frames with `Theme`, so the
 * examples and the references follow the page. Before the first paint, the early-theme partial applies a stored
 * theme already; this module takes over from there.
 *
 * @file
 **/



//###[ CONSTANTS ]######################################################################################################

const
	THEME_STORAGE_KEY = 'jig.site.theme',
	THEMES = ['auto', 'light', 'dark']
;



//###[ HELPERS ]########################################################################################################

// storage can be missing or throw (private windows, blocked site data); everything works without it
export function readStorage(key){
	try {
		return window.localStorage.getItem(key);
	} catch {
		return null;
	}
}



export function writeStorage(key, value){
	try {
		window.localStorage.setItem(key, `${value}`);
	} catch {
		// remembering is a convenience only
	}
}



//###[ THEME ]##########################################################################################################

class ThemeSingleton {

	#theme;
	#eRoots = new Set([document.documentElement]);
	#eSwitchValues = new Set();

	constructor(){
		const storedTheme = readStorage(THEME_STORAGE_KEY);

		this.#theme = THEMES.includes(storedTheme) ? storedTheme : 'auto';
	}



	cycle(){
		this.#theme = THEMES[(THEMES.indexOf(this.#theme) + 1) % THEMES.length];
		writeStorage(THEME_STORAGE_KEY, this.#theme);
		this.#apply();
	}



	// a frame's root element, applied to now and on every change; a frame registers again after each navigation
	addRoot(eRoot){
		this.#eRoots.add(eRoot);
		this.#apply();
	}



	addSwitch(eSwitch){
		const eValue = eSwitch.querySelector('.value');

		if( eValue !== null ){
			this.#eSwitchValues.add(eValue);
		}

		eSwitch.addEventListener('click', () => {
			this.cycle();
		});

		eSwitch.hidden = false;
		this.#apply();
	}



	#apply(){
		this.#eRoots.forEach(eRoot => {
			// roots of frames that navigated away are detached, and done with
			if( !eRoot.isConnected ){
				this.#eRoots.delete(eRoot);
				return;
			}

			if( this.#theme === 'auto' ){
				delete eRoot.dataset.theme;
			} else {
				eRoot.dataset.theme = this.#theme;
			}
		});

		this.#eSwitchValues.forEach(eValue => {
			eValue.textContent = this.#theme;
		});
	}

}

export const Theme = new ThemeSingleton();



//###[ INIT ]###########################################################################################################

document.querySelectorAll('.site-header .theme-switch').forEach(eSwitch => {
	Theme.addSwitch(eSwitch);
});
