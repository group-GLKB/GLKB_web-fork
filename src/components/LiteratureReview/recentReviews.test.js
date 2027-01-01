/**
 * The same topic started again within ten minutes is asked about first (analytics list item 10,
 * 2026-12-18): these are the rules the reminder goes by.
 */
import {
    agoText, DUPLICATE_WINDOW_MS, findRecentReview, forgetReview, RECENT_REVIEWS_KEY, rememberPublicId, rememberReview, topicKey,
} from './recentReviews';

const T0 = 1_766_000_000_000;

beforeEach(() => localStorage.clear());

it('matches the same topic whatever its case and spacing', () => {
    expect(topicKey('  Gut microbiome\n and   DEPRESSION ')).toBe('gut microbiome and depression');
    rememberReview('Gut microbiome and depression', 7, T0);
    expect(findRecentReview('gut  microbiome and Depression', 7, T0 + 60_000)).toMatchObject({ at: T0 });
});

it('does not match another topic, another reader, or an empty topic', () => {
    rememberReview('Gut microbiome and depression', 7, T0);
    expect(findRecentReview('Gut microbiome and anxiety', 7, T0 + 1000)).toBeNull();
    expect(findRecentReview('Gut microbiome and depression', 8, T0 + 1000)).toBeNull();
    expect(findRecentReview('   ', 7, T0 + 1000)).toBeNull();
    expect(rememberReview('   ', 7, T0)).toBeNull();
});

it('forgets a start after ten minutes', () => {
    rememberReview('Gut microbiome and depression', 7, T0);
    expect(findRecentReview('Gut microbiome and depression', 7, T0 + DUPLICATE_WINDOW_MS - 1)).not.toBeNull();
    expect(findRecentReview('Gut microbiome and depression', 7, T0 + DUPLICATE_WINDOW_MS)).toBeNull();
});

it('links the reminder to the review once the stream names it, and finds the latest start', () => {
    const first = rememberReview('Topic A', 7, T0);
    rememberPublicId(first, 'p1', T0 + 1000);
    const second = rememberReview('Topic A', 7, T0 + 2000);
    expect(findRecentReview('Topic A', 7, T0 + 3000)).toEqual({ user: 7, key: 'topic a', publicId: null, at: second });
    rememberPublicId(second, 'p2', T0 + 4000);
    expect(findRecentReview('Topic A', 7, T0 + 5000).publicId).toBe('p2');
});

it('survives storage it cannot read', () => {
    localStorage.setItem(RECENT_REVIEWS_KEY, '{not json');
    expect(findRecentReview('Topic A', 7, T0)).toBeNull();
    localStorage.setItem(RECENT_REVIEWS_KEY, JSON.stringify({ not: 'a list' }));
    expect(findRecentReview('Topic A', 7, T0)).toBeNull();
    rememberReview('Topic A', 7, T0);
    expect(findRecentReview('Topic A', 7, T0 + 1)).not.toBeNull();
});

it('says how long ago in words', () => {
    expect(agoText(T0, T0 + 30_000)).toBe('less than a minute ago');
    expect(agoText(T0, T0 + 61_000)).toBe('1 minute ago');
    expect(agoText(T0, T0 + 5 * 60_000)).toBe('5 minutes ago');
});

it('forgets a start that ended without a review', () => {
    const first = rememberReview('Topic A', 7, T0);
    forgetReview(first, T0 + 1000);
    expect(findRecentReview('Topic A', 7, T0 + 2000)).toBeNull();
});
