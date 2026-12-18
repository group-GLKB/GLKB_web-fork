/**
 * What the Options drawer's choices send. Knowledge Graph starts on Auto (owner, 2026-12-18) and
 * Figures Off, so a question at the defaults asks for the graph at High and nothing at Low or
 * Medium. Auto follows the effort: both tools from High up. Extra (deep research) is sent neither:
 * it does both on its own.
 */
import {
    answerFlags,
    DEFAULT_COMPOSER_OPTIONS,
    isRecommendedTool,
    optionsChanged,
    searchFilters,
} from './index';

describe('answerFlags', () => {
    it('the defaults ask for nothing at Low and Medium', () => {
        expect(DEFAULT_COMPOSER_OPTIONS).toMatchObject({ kg: 'auto', fig: 'off' });
        expect(answerFlags(DEFAULT_COMPOSER_OPTIONS, 'low')).toEqual({});
        expect(answerFlags(DEFAULT_COMPOSER_OPTIONS, 'medium')).toEqual({});
        expect(answerFlags(undefined, 'medium')).toEqual({});
    });

    // Owner, 2026-12-18: the graph is on by default at High (and Extra, which always draws it).
    it('the defaults ask for the graph, and no figures, at High', () => {
        expect(answerFlags(DEFAULT_COMPOSER_OPTIONS, 'high')).toEqual({ graph: true });
        expect(answerFlags(undefined, 'high')).toEqual({ graph: true });
    });

    it('the reader can still turn the graph off at High', () => {
        expect(answerFlags({ ...DEFAULT_COMPOSER_OPTIONS, kg: 'off' }, 'high')).toEqual({});
    });

    it('follows Off and On at Medium; Auto there is neither', () => {
        expect(answerFlags({ ...DEFAULT_COMPOSER_OPTIONS, kg: 'off', fig: 'on' }, 'medium')).toEqual({ figures: true });
        expect(answerFlags({ ...DEFAULT_COMPOSER_OPTIONS, kg: 'on', fig: 'auto' }, 'medium')).toEqual({ graph: true });
        expect(answerFlags({ ...DEFAULT_COMPOSER_OPTIONS, kg: 'auto', fig: 'auto' }, 'medium')).toEqual({});
        expect(answerFlags({ ...DEFAULT_COMPOSER_OPTIONS, kg: 'off', fig: 'off' }, 'medium')).toEqual({});
    });

    it('Auto at High is both tools', () => {
        expect(answerFlags({ ...DEFAULT_COMPOSER_OPTIONS, kg: 'auto', fig: 'auto' }, 'high'))
            .toEqual({ graph: true, figures: true });
    });

    it('sends neither at Extra, whatever was chosen', () => {
        expect(answerFlags({ ...DEFAULT_COMPOSER_OPTIONS, kg: 'on', fig: 'on' }, 'extra')).toEqual({});
    });
});

describe('searchFilters', () => {
    it('maps the article type and the sort to what the chat request takes', () => {
        expect(searchFilters(DEFAULT_COMPOSER_OPTIONS)).toEqual({ filters: [], rankingMode: 'default' });
        expect(searchFilters({ paperType: 'Reviews only', sortBy: 'Most recent first' }))
            .toEqual({ filters: ['review'], rankingMode: 'recent' });
        expect(searchFilters({ paperType: 'Exclude reviews', sortBy: 'High impact first' }))
            .toEqual({ filters: ['non_review'], rankingMode: 'high_impact' });
    });
});

describe('optionsChanged', () => {
    it('is false at the defaults and true once anything moves', () => {
        expect(optionsChanged(DEFAULT_COMPOSER_OPTIONS)).toBe(false);
        expect(optionsChanged({ ...DEFAULT_COMPOSER_OPTIONS, fig: 'auto' })).toBe(true);
        expect(optionsChanged({ ...DEFAULT_COMPOSER_OPTIONS, kg: 'off' })).toBe(true);
    });
});

describe('isRecommendedTool', () => {
    it('marks the knowledge graph at High and Extra only', () => {
        expect(isRecommendedTool('kg', 'high')).toBe(true);
        expect(isRecommendedTool('kg', 'extra')).toBe(true);
        ['low', 'medium', 'max', undefined].forEach((effort) => {
            expect(isRecommendedTool('kg', effort)).toBe(false);
        });
        ['low', 'medium', 'high', 'extra', 'max'].forEach((effort) => {
            expect(isRecommendedTool('fig', effort)).toBe(false);
        });
    });
});
