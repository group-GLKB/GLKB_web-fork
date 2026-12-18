/**
 * The reviews this browser started in the last few minutes, so starting the SAME topic again asks
 * first (analytics list item 10, 2026-12-18: one reader started one topic three times in two minutes
 * and paid 60 credits; another five times in an hour). Each start is charged, and the earlier review
 * is usually still being written, so the second click is most often a mistake.
 *
 * Kept in localStorage, not on the server: it is a reminder, not a rule — the reader can always
 * start again — and it needs no change to the backend. It covers every tab of this browser; a
 * review started on another device is not seen.
 *
 * Entries: { user, key, publicId, at }. `key` is the topic with case and runs of spaces ignored, so
 * a pasted copy of the same prompt matches. `user` keeps two accounts on one browser apart.
 */
export const RECENT_REVIEWS_KEY = 'glkb_recent_reviews';
export const DUPLICATE_WINDOW_MS = 10 * 60 * 1000;
const MAX_ENTRIES = 20;

export const topicKey = (topic) => String(topic || '').trim().replace(/\s+/g, ' ').toLowerCase();

const read = (now) => {
    try {
        const list = JSON.parse(window.localStorage.getItem(RECENT_REVIEWS_KEY) || '[]');
        if (!Array.isArray(list)) return [];
        return list.filter((e) => e && typeof e.key === 'string' && Number.isFinite(e.at)
            && now - e.at < DUPLICATE_WINDOW_MS && e.at <= now);
    } catch {
        return [];
    }
};

const write = (list) => {
    try {
        window.localStorage.setItem(RECENT_REVIEWS_KEY, JSON.stringify(list.slice(-MAX_ENTRIES)));
    } catch {
        /* private mode or full: the reminder is best effort */
    }
};

const sameUser = (entry, user) => String(entry.user ?? '') === String(user ?? '');

/** The latest review of this topic this reader started within the window, or null. */
export const findRecentReview = (topic, user, now = Date.now()) => {
    const key = topicKey(topic);
    if (!key) return null;
    const hits = read(now).filter((e) => e.key === key && sameUser(e, user));
    return hits.length ? hits[hits.length - 1] : null;
};

/** Record a start; returns its `at`, by which `rememberPublicId` finds it again. */
export const rememberReview = (topic, user, now = Date.now()) => {
    const key = topicKey(topic);
    if (!key) return null;
    write([...read(now), { user: user ?? null, key, publicId: null, at: now }]);
    return now;
};

/** The started review's address, once the stream names it, so the reminder can link to it. */
export const rememberPublicId = (at, publicId, now = Date.now()) => {
    if (!at || !publicId) return;
    write(read(now).map((e) => (e.at === at && !e.publicId ? { ...e, publicId: String(publicId) } : e)));
};

/** A start that ended without a review (stopped, failed, refused): nothing to remind the reader of. */
export const forgetReview = (at, now = Date.now()) => {
    if (!at) return;
    write(read(now).filter((e) => e.at !== at));
};

/** "2 minutes ago", "just now" — for the reminder. */
export const agoText = (at, now = Date.now()) => {
    const minutes = Math.floor(Math.max(0, now - at) / 60000);
    if (minutes < 1) return 'less than a minute ago';
    return minutes === 1 ? '1 minute ago' : `${minutes} minutes ago`;
};
