/**
 * What a Regenerate or an Edit re-asks a turn with (resubmitOptions.js).
 *
 * prod report 2026-12-15: both went out without search options, so a Premium question was
 * regenerated — and charged — at the default tier, with no filters, ranking or answer options.
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import { DEFAULT_COMPOSER_OPTIONS } from '../Units/ComposerOptions';
import { resubmitSearchOptions, turnOptionsOf } from './resubmitOptions';

describe('the options a turn records on its question', () => {
    it('keeps the tier, filters, ranking and article cap it was sent with', () => {
        expect(turnOptionsOf({
            serviceTier: 'premium', filters: ['review'], rankingMode: 'recent', maxArticles: 30,
            investigateEnabled: false, figures: true,
        })).toEqual({ serviceTier: 'premium', filters: ['review'], rankingMode: 'recent', maxArticles: 30 });
    });

    it('records nothing for a turn sent without options', () => {
        expect(turnOptionsOf(null)).toEqual({});
        expect(turnOptionsOf({ serviceTier: '' })).toEqual({});
    });
});

describe('re-asking a turn', () => {
    it('prefers the tier and filters the turn was asked with', () => {
        const options = resubmitSearchOptions({
            question: { role: 'user', turnOptions: { serviceTier: 'premium', filters: ['review'], rankingMode: 'high_impact' } },
            answer: { role: 'assistant', answerOptions: { graph: true } },
            serviceTier: 'standard',
            composerOptions: DEFAULT_COMPOSER_OPTIONS,
            effort: 'medium',
        });
        expect(options).toEqual({
            serviceTier: 'premium', filters: ['review'], rankingMode: 'high_impact', figures: false, graph: true,
        });
    });

    it('a turn without a record goes out as a follow-up would now: the picker\'s tier, the drawer\'s options', () => {
        const options = resubmitSearchOptions({
            question: { role: 'user' },
            answer: { role: 'assistant' },
            serviceTier: 'premium',
            composerOptions: { ...DEFAULT_COMPOSER_OPTIONS, paperType: 'Reviews only', sortBy: 'Most recent first', kg: 'off', fig: 'on' },
            effort: 'high',
        });
        expect(options).toEqual({
            serviceTier: 'premium', filters: ['review'], rankingMode: 'recent', figures: true, graph: false,
        });
    });

    it('never leaves the tier out — that is what sent a Premium regenerate at Standard', () => {
        const options = resubmitSearchOptions({ question: {}, serviceTier: 'premium', composerOptions: null });
        expect(options.serviceTier).toBe('premium');
    });

    it('a failed turn\'s answer reports no options, so the drawer\'s are used', () => {
        const options = resubmitSearchOptions({
            question: { turnOptions: { serviceTier: 'premium' } },
            answer: { role: 'assistant', content: 'Sorry, I encountered an error' },
            serviceTier: 'standard',
            composerOptions: { ...DEFAULT_COMPOSER_OPTIONS, kg: 'on' },
            effort: 'medium',
        });
        expect(options).toMatchObject({ serviceTier: 'premium', graph: true });
    });
});

describe('Regenerate and Edit (index.jsx)', () => {
    const source = readFileSync(join(__dirname, 'index.jsx'), 'utf-8');
    const between = (start, end) => {
        const from = source.indexOf(start);
        expect(from).toBeGreaterThan(-1);
        const to = source.indexOf(end, from);
        expect(to).toBeGreaterThan(from);
        return source.slice(from, to);
    };

    it('a turn records what it was asked with on its question', () => {
        const turn = between('const handleSubmit = async', 'const optimisticRunHistory');
        expect(turn).toContain('turnOptions: turnOptionsOf(requestSearchOptions),');
    });

    it('Regenerate sends the turn\'s options', () => {
        const body = between('const handleRegenerateResponse = async', 'const handleAskInInvestigate');
        expect(body).toMatch(/searchOptions: resubmitSearchOptions\(\{\s*question: userMessage,\s*answer: assistantMessage,\s*serviceTier,\s*composerOptions,/);
    });

    it('Edit sends the turn\'s options', () => {
        const body = between('const handleSaveEdit = async', 'const handleCopyMessage');
        expect(body).toMatch(/searchOptions: resubmitSearchOptions\(\{\s*question: editedQuestion,\s*answer: editedAnswer,\s*serviceTier,\s*composerOptions,/);
    });
});
