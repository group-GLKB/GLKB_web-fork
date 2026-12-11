/**
 * How the chat page offers "Suggestions" (SuggestionDialog.jsx, service/Suggestions.js).
 *
 * The dialog itself is covered in SuggestionDialog.test.jsx. The header button sits inside a
 * component of several thousand lines, so its gate is asserted in the source, as the other wiring
 * tests do.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

const source = readFileSync(join(__dirname, 'index.jsx'), 'utf-8');
const features = readFileSync(join(__dirname, '../../config/features.js'), 'utf-8');

describe('Suggestions on the chat page', () => {
    it('is held off glkb.org until the production backend has POST /api/v1/suggestions', () => {
        expect(features).toContain('export const SUGGESTIONS_ENABLED = !isProductionSite();');
    });

    it('shows its header button only when the flag is on and the reader is signed in', () => {
        const at = source.indexOf('onClick={handleOpenSuggestion}');
        expect(at).toBeGreaterThan(-1);
        const opening = source.slice(source.lastIndexOf('{', source.lastIndexOf('<MuiButton', at)), at);
        expect(opening).toContain('{SUGGESTIONS_ENABLED && !authLoading && isAuthenticated && (');
        expect(source.match(/onClick=\{handleOpenSuggestion\}/g)).toHaveLength(1);
    });
});
