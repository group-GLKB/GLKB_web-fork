/**
 * "Suggestions" is offered on every page (sidebar, Settings, site footer) and is one dialog, mounted
 * once by the app layout (components/Suggestions). An event joins them, so the site footer needs
 * nothing from sign-in or the API.
 */
export const SUGGESTIONS_OPEN_EVENT = 'glkb-open-suggestions';

export const openSuggestions = () => window.dispatchEvent(new CustomEvent(SUGGESTIONS_OPEN_EVENT));

/** The page a suggestion is sent from, for the team: `/library`, `/chat`. The conversation's or
 *  review's own id is left out: a suggestion is about GLKB, not about what is on the page. */
export const suggestionPage = (pathname) => {
    const path = String(pathname || '/').replace(/^(\/(?:chat|literature-review))\/.*$/, '$1');
    return /^\/[^?#\s]{0,199}$/.test(path) ? path : undefined;
};
