/**
 * /admin/feedback — the team's queue of readers' comments on answers (2026-12-09).
 *
 * Operators only: the backend answers 403 to anyone not on its ADMIN_EMAILS list, and this page
 * then says so. Each comment shows the question and answer it is about and how the reader agreed
 * to be reached. Adopt grants the policy's review credits once and emails a thank-you to an email
 * contact (with an optional line from the team); a reader who chose a text is texted by hand.
 * The promise in the dialog is a review within 48 hours, so the queue is oldest first and shows
 * how long each comment has waited.
 */
import './scoped.css';

import React, { useCallback, useEffect, useState } from 'react';

import { feedbackErrorText, listFeedbackForReview, reviewFeedback } from '../../service/Feedback';
import { parseServerTime } from '../../utils/serverTime';

const TABS = [
    { id: 'pending', label: 'To review' },
    { id: 'adopted', label: 'Adopted' },
    { id: 'dismissed', label: 'Dismissed' },
    { id: 'all', label: 'All feedback' },
];
const PAGE = 50;
const REVIEW_HOURS = 48;

const formatWhen = (value) => {
    const date = parseServerTime(value);
    return date
        ? date.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
        : '—';
};

export const hoursSince = (value, now = Date.now()) => {
    const date = parseServerTime(value);
    return date ? Math.max(0, Math.floor((now - date.getTime()) / 3600000)) : null;
};

export const contactText = (contact) => {
    if (contact?.method === 'phone') return `Text: ${contact.value}`;
    if (contact?.method === 'account_email' || contact?.method === 'other_email') {
        return `Email: ${contact.value || '(no address)'}`;
    }
    return 'Does not want to be contacted';
};

const isEmailContact = (contact) => (
    (contact?.method === 'account_email' || contact?.method === 'other_email') && Boolean(contact?.value)
);

/** The sentence shown after an adoption: what happened, and what is left for the team to do. */
export const adoptedText = ({ credits_granted: credits, email_sent: emailed, item }) => {
    const granted = credits > 0 ? `${credits} credits granted.` : 'Adopted.';
    if (emailed) return `${granted} Thank-you email sent to ${item.contact.value}.`;
    if (item.contact?.method === 'phone') return `${granted} Text them at ${item.contact.value}.`;
    if (isEmailContact(item.contact)) {
        return `${granted} The email could not be sent; write to ${item.contact.value} yourself.`;
    }
    return `${granted} They chose not to be contacted.`;
};

function Stars({ rating }) {
    return (
        <span className="fa-stars" aria-label={`${rating} of 5 stars`}>
            {'★★★★★'.slice(0, rating)}
            <span className="fa-stars-off">{'★★★★★'.slice(rating)}</span>
        </span>
    );
}

function FeedbackCard({ item, reviewCredits, onReviewed }) {
    const [note, setNote] = useState(item.review_note || '');
    const [message, setMessage] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [result, setResult] = useState('');
    const waited = item.review_status === 'pending' ? hoursSince(item.updated_at || item.created_at) : null;
    const canDecide = item.review_status === 'pending' || item.review_status === 'dismissed';

    const decide = async (decision) => {
        setBusy(true);
        setError('');
        try {
            const data = await reviewFeedback(item.id, {
                decision,
                note: note.trim(),
                message: decision === 'adopt' ? message.trim() : '',
            });
            setResult(decision === 'adopt' ? adoptedText(data) : 'Dismissed.');
            onReviewed(data.item);
        } catch (err) {
            setError(feedbackErrorText(err, 'Could not save the review. Try again.'));
        } finally {
            setBusy(false);
        }
    };

    return (
        <article className="fa-card" aria-label={`Feedback ${item.id}`}>
            <header className="fa-card-head">
                <Stars rating={item.rating} />
                <span className="fa-user">{item.user_email || `user ${item.user_id}`}</span>
                <span className="fa-when">{formatWhen(item.updated_at || item.created_at)}</span>
                {waited !== null ? (
                    <span className={`fa-waited${waited >= REVIEW_HOURS ? ' is-late' : ''}`}>
                        waiting {waited} h
                    </span>
                ) : null}
                {item.instant_credits > 0 ? <span className="fa-chip">+{item.instant_credits} at once</span> : null}
                {item.review_status === 'adopted' ? (
                    <span className="fa-chip is-adopted">Adopted · +{item.review_credits}</span>
                ) : null}
                {item.review_status === 'dismissed' ? <span className="fa-chip">Dismissed</span> : null}
            </header>

            {item.feedback ? <p className="fa-comment">{item.feedback}</p> : <p className="fa-muted">Stars only.</p>}
            <p className="fa-contact">{contactText(item.contact)}</p>

            {item.question || item.answer ? (
                <details className="fa-context">
                    <summary>The question and answer</summary>
                    {item.question ? <p className="fa-question">{item.question}</p> : null}
                    {item.answer ? <pre className="fa-answer">{item.answer}</pre> : null}
                </details>
            ) : (
                <p className="fa-muted">Rated the whole conversation (before per-answer feedback).</p>
            )}

            {item.reviewed_by ? (
                <p className="fa-muted">
                    {item.review_status === 'adopted' ? 'Adopted' : 'Dismissed'} by {item.reviewed_by}, {formatWhen(item.reviewed_at)}
                    {item.notified_at ? ' · thank-you email sent' : ''}
                    {item.review_note ? ` · note: ${item.review_note}` : ''}
                </p>
            ) : null}

            {canDecide && item.feedback ? (
                <div className="fa-actions">
                    {isEmailContact(item.contact) ? (
                        <label className="fa-field">
                            <span>A line for the thank-you email (optional)</span>
                            <textarea
                                rows={2}
                                maxLength={1000}
                                value={message}
                                onChange={(event) => setMessage(event.target.value)}
                                placeholder="We’re adding this in the next release."
                            />
                        </label>
                    ) : null}
                    <label className="fa-field">
                        <span>Internal note (optional, never shown to the reader)</span>
                        <input maxLength={2000} value={note} onChange={(event) => setNote(event.target.value)} />
                    </label>
                    <div className="fa-buttons">
                        {item.review_status === 'pending' ? (
                            <button type="button" className="fa-btn" disabled={busy} onClick={() => decide('dismiss')}>
                                Dismiss
                            </button>
                        ) : null}
                        <button type="button" className="fa-btn is-primary" disabled={busy} onClick={() => decide('adopt')}>
                            {busy ? 'Saving…' : `Adopt · +${reviewCredits} credits`}
                        </button>
                    </div>
                </div>
            ) : null}
            {error ? <p className="fa-error" role="alert">{error}</p> : null}
            {result ? <p className="fa-result" role="status">{result}</p> : null}
        </article>
    );
}

export default function FeedbackAdmin() {
    const [tab, setTab] = useState('pending');
    const [page, setPage] = useState(null);
    const [state, setState] = useState('loading'); // loading | ready | forbidden | error
    const [loadingMore, setLoadingMore] = useState(false);

    const load = useCallback(async (status, offset = 0) => {
        const data = await listFeedbackForReview({ status, limit: PAGE, offset });
        return data;
    }, []);

    useEffect(() => {
        let live = true;
        setState('loading');
        setPage(null);
        load(tab)
            .then((data) => { if (live) { setPage(data); setState('ready'); } })
            .catch((err) => {
                if (!live) return;
                setState(err?.response?.status === 403 ? 'forbidden' : 'error');
            });
        return () => { live = false; };
    }, [tab, load]);

    const loadMore = async () => {
        setLoadingMore(true);
        try {
            const data = await load(tab, page.items.length);
            setPage((prev) => ({ ...data, items: [...prev.items, ...data.items] }));
        } catch (err) {
            setState('error');
        } finally {
            setLoadingMore(false);
        }
    };

    // The card stays where it is with its result line; the counts move at once.
    const onReviewed = (item) => {
        setPage((prev) => {
            if (!prev) return prev;
            const before = prev.items.find((row) => row.id === item.id)?.review_status;
            const counts = { ...prev.counts };
            if (before && counts[before] !== undefined) counts[before] = Math.max(0, counts[before] - 1);
            if (counts[item.review_status] !== undefined) counts[item.review_status] += 1;
            return { ...prev, counts, items: prev.items.map((row) => (row.id === item.id ? item : row)) };
        });
    };

    return (
        <div className="feedback-admin">
            <main className="fa-main">
                <h1>Feedback review</h1>
                <p className="fa-intro">
                    Readers’ comments on answers, oldest first. Adopting one adds {page?.review_credits ?? 50} credits
                    to the reader’s account and sends a thank-you to an email contact. We aim to review within {REVIEW_HOURS} hours.
                </p>

                {state === 'forbidden' ? (
                    <p className="fa-error" role="alert">This page is for the GLKB team. Sign in with a team account.</p>
                ) : null}
                {state === 'error' ? (
                    <p className="fa-error" role="alert">Feedback could not be loaded. Reload to try again.</p>
                ) : null}

                {state !== 'forbidden' ? (
                    <div className="fa-tabs" role="tablist" aria-label="Review status">
                        {TABS.map(({ id, label }) => (
                            <button
                                key={id}
                                type="button"
                                role="tab"
                                aria-selected={tab === id}
                                className={`fa-tab${tab === id ? ' is-active' : ''}`}
                                onClick={() => setTab(id)}
                            >
                                {label}
                                {page?.counts?.[id] !== undefined ? <span className="fa-count">{page.counts[id]}</span> : null}
                            </button>
                        ))}
                    </div>
                ) : null}

                {state === 'loading' ? <p className="fa-muted">Loading…</p> : null}
                {state === 'ready' && page.items.length === 0 ? (
                    <p className="fa-muted">{tab === 'pending' ? 'Nothing to review.' : 'None yet.'}</p>
                ) : null}
                {state === 'ready' ? (
                    <div className="fa-list">
                        {page.items.map((item) => (
                            <FeedbackCard
                                key={item.id}
                                item={item}
                                reviewCredits={page.review_credits}
                                onReviewed={onReviewed}
                            />
                        ))}
                    </div>
                ) : null}
                {state === 'ready' && page.items.length < page.total ? (
                    <button type="button" className="fa-btn fa-more" disabled={loadingMore} onClick={loadMore}>
                        {loadingMore ? 'Loading…' : `Show more (${page.total - page.items.length})`}
                    </button>
                ) : null}
            </main>
        </div>
    );
}
