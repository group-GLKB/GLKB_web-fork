/**
 * /admin/feedback — the team's queue of readers' comments on answers (2026-12-09).
 *
 * Operators only: the backend answers 403 to anyone not on its ADMIN_EMAILS list, and this page
 * then says so. Each comment shows the question and answer it is about and how the reader agreed
 * to be reached. Adopt grants the policy's review credits once and emails a thank-you to an email
 * contact (with an optional line from the team); a reader who chose a text is texted by hand.
 * The promise in the dialog is a review within 48 hours, so the queue is oldest first and shows
 * how long each comment has waited.
 *
 * Calls (2026-12-10): a reader may offer a short call with the team. Those wait under "Calls";
 * the team sets the call up through the contact shown, then marks it done (the policy's
 * interview credits, once, and a thank-you to an email contact) or "No call".
 *
 * Replies (2027-01-01): an operator can write to a reader who agreed to be contacted, at any time
 * and as often as needed. Every reply and every decision stays on the card with who and when.
 */
import './scoped.css';

import React, { useCallback, useEffect, useState } from 'react';

import {
    feedbackErrorText,
    listFeedbackForReview,
    markInterview,
    replyToFeedback,
    reviewFeedback,
} from '../../service/Feedback';
import { parseServerTime } from '../../utils/serverTime';

const TABS = [
    { id: 'pending', label: 'To review' },
    { id: 'calls', label: 'Calls' },
    { id: 'adopted', label: 'Adopted' },
    { id: 'dismissed', label: 'Dismissed' },
    { id: 'all', label: 'All' },
];
const PAGE = 50;
const REVIEW_HOURS = 48;
const PER_ANSWER_SINCE = new Date('2026-12-09T00:00:00Z');

/* Feedback and suggestions number their rows separately: a row is its kind AND its id. A
   backend from before the merge sends no kind, and only feedback. */
const isSuggestion = (item) => item?.kind === 'suggestion';
const rowKey = (item) => `${item.kind || 'feedback'}-${item.id}`;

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
    if (isSuggestion(item)) return `${granted} No email: they were not asked if we may write.`;
    return `${granted} They chose not to be contacted.`;
};

/** The sentence shown after a call is marked done. */
export const callDoneText = ({ credits_granted: credits, email_sent: emailed, item }) => {
    const granted = credits > 0 ? `${credits} credits granted.` : 'Marked done.';
    if (emailed) return `${granted} Thank-you email sent to ${item.contact.value}.`;
    if (item.contact?.method === 'phone') return `${granted} Text them at ${item.contact.value} to say thanks.`;
    return granted;
};

/** The sentence shown after a reply, or null when its email failed (that one is an error). */
export const repliedText = ({ email_sent: emailed, item }) => {
    if (emailed) return `Reply sent to ${item.contact.value}.`;
    return item.contact?.method === 'phone' ? 'Saved.' : null;
};

const ACTIONS = {
    reply: 'Replied',
    text: 'Texted',
    adopt: 'Adopted',
    dismiss: 'Dismissed',
    call_done: 'Call marked done',
    call_skip: 'Marked no call',
};

/** "Adopted by op@glkb.org · Jan 1, 2027, 5:09 PM · +50 credits · email sent" */
export const historyText = ({ action, by, at, credits, email_sent: emailed }) => [
    `${ACTIONS[action] || action} by ${by}`,
    parseServerTime(at)?.toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }) || '—',
    credits > 0 ? `+${credits} credits` : null,
    emailed ? 'email sent' : null,
    emailed === false ? 'email failed' : null,
    action === 'reply' && emailed == null ? 'not known if the email was sent' : null,
].filter(Boolean).join(' · ');

/* Which tab count a row adds to: its review status, and its call ("calls" offered, "called"
   held). */
const countKeys = (item) => [
    item?.review_status,
    item?.interview_status === 'requested' ? 'calls' : null,
    item?.interview_status === 'done' ? 'called' : null,
].filter(Boolean);

function Stars({ rating }) {
    return (
        <span className="fa-stars" aria-label={`${rating} of 5 stars`}>
            {'★★★★★'.slice(0, rating)}
            <span className="fa-stars-off">{'★★★★★'.slice(rating)}</span>
        </span>
    );
}

function FeedbackCard({ item, reviewCredits, interviewCredits, onReviewed }) {
    const [note, setNote] = useState(item.review_note || '');
    const [message, setMessage] = useState('');
    const [busy, setBusy] = useState(''); // what is being saved: reply | call | review
    const [error, setError] = useState('');
    const [result, setResult] = useState('');
    const [reply, setReply] = useState(null); // null: the box is closed
    const [replyError, setReplyError] = useState('');
    const byPhone = item.contact?.method === 'phone' && Boolean(item.contact.value);
    // A backend from before replies sends no history: no box for what it would refuse.
    const canReply = Array.isArray(item.history) && (byPhone || isEmailContact(item.contact));
    const waiting = item.review_status === 'pending' || item.interview_status === 'requested';
    const waited = waiting ? hoursSince(item.updated_at || item.created_at) : null;
    const canDecide = (item.review_status === 'pending' || item.review_status === 'dismissed') && Boolean(item.feedback);
    const canCall = item.interview_status === 'requested' || item.interview_status === 'skipped';

    const sendReply = async () => {
        setBusy('reply');
        setError('');
        setReplyError('');
        setResult('');
        try {
            const data = await replyToFeedback(item.id, { kind: item.kind, by: byPhone ? 'text' : 'email', message: reply.trim() });
            const done = repliedText(data);
            if (done) {
                setResult(done);
                setReply(null);
            } else {
                setReplyError(`The email could not be sent. Try again, or write to ${data.item.contact.value} yourself.`);
            }
            onReviewed(data.item);
        } catch (err) {
            setReplyError(feedbackErrorText(err, 'Could not send the reply. Reload the page to see whether it was saved.'));
        } finally {
            setBusy('');
        }
    };

    const call = async (decision) => {
        setBusy('call');
        setError('');
        setResult('');
        try {
            const data = await markInterview(item.id, { decision, note: note.trim() });
            setResult(decision === 'done' ? callDoneText(data) : 'No call.');
            onReviewed(data.item);
        } catch (err) {
            setError(feedbackErrorText(err, 'Could not save. Try again.'));
        } finally {
            setBusy('');
        }
    };

    const decide = async (decision) => {
        setBusy('review');
        setError('');
        setResult('');
        try {
            const data = await reviewFeedback(item.id, {
                kind: item.kind,
                decision,
                note: note.trim(),
                message: decision === 'adopt' ? message.trim() : '',
            });
            setResult(decision === 'adopt' ? adoptedText(data) : 'Dismissed.');
            onReviewed(data.item);
        } catch (err) {
            setError(feedbackErrorText(err, 'Could not save the review. Try again.'));
        } finally {
            setBusy('');
        }
    };

    return (
        <article className="fa-card" aria-label={`${isSuggestion(item) ? 'Suggestion' : 'Feedback'} ${item.id}`}>
            <header className="fa-card-head">
                {isSuggestion(item) ? <span className="fa-chip">Suggestion</span> : <Stars rating={item.rating} />}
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
                {item.interview_status === 'requested' ? <span className="fa-chip is-call">Open to a call</span> : null}
                {item.interview_status === 'done' ? (
                    <span className="fa-chip is-adopted">Call done · +{item.interview_credits}</span>
                ) : null}
                {item.interview_status === 'skipped' ? <span className="fa-chip">No call</span> : null}
            </header>

            {item.feedback ? <p className="fa-comment">{item.feedback}</p> : <p className="fa-muted">Stars only.</p>}
            <p className="fa-contact">
                {isSuggestion(item) && !item.contact?.method ? 'Not asked about contact' : contactText(item.contact)}
            </p>

            {isSuggestion(item) ? (
                <p className="fa-muted">
                    {item.page ? `Sent from ${item.page}`
                        : item.conversation_title ? `Conversation: ${item.conversation_title}` : 'About GLKB in general.'}
                </p>
            ) : item.question || item.answer ? (
                <details className="fa-context">
                    <summary>The question and answer</summary>
                    {item.question ? <p className="fa-question">{item.question}</p> : null}
                    {item.answer ? <pre className="fa-answer">{item.answer}</pre> : null}
                </details>
            ) : (
                <p className="fa-muted">
                    {parseServerTime(item.created_at) < PER_ANSWER_SINCE
                        ? 'Rated the whole conversation (before per-answer feedback).'
                        : 'The reader regenerated or edited this answer since, so it is no longer in the conversation.'}
                </p>
            )}

            {item.history?.length > 0 ? (
                <ol className="fa-history" aria-label="History">
                    {item.history.map((entry, index) => (
                        <li key={index}>
                            {historyText(entry)}
                            {entry.message ? <p className="fa-said">{entry.message}</p> : null}
                        </li>
                    ))}
                </ol>
            ) : null}
            {item.history && item.review_note ? <p className="fa-muted">Internal note: {item.review_note}</p> : null}
            {!item.history && item.reviewed_by ? (
                <p className="fa-muted">
                    {item.review_status === 'adopted' ? 'Adopted' : 'Dismissed'} by {item.reviewed_by}, {formatWhen(item.reviewed_at)}
                    {item.notified_at ? ' · thank-you email sent' : ''}
                    {item.review_note ? ` · note: ${item.review_note}` : ''}
                </p>
            ) : null}
            {!item.history && item.interviewed_by ? (
                <p className="fa-muted">
                    {item.interview_status === 'done' ? 'Call marked done' : 'Marked no call'} by {item.interviewed_by}, {formatWhen(item.interviewed_at)}
                </p>
            ) : null}

            {canReply && reply === null ? (
                <button type="button" className="fa-btn fa-reply" disabled={Boolean(busy)} onClick={() => { setReply(''); setReplyError(''); setResult(''); }}>
                    {byPhone ? 'Record a text' : 'Reply'}
                </button>
            ) : null}
            {canReply && reply !== null ? (
                <div className="fa-actions">
                    <label className="fa-field">
                        <span>
                            {byPhone
                                ? `Text ${item.contact.value} yourself, then save what you wrote`
                                : `Your reply, emailed to ${item.contact.value} from the GLKB team`}
                        </span>
                        <textarea
                            rows={4}
                            maxLength={5000}
                            autoFocus
                            value={reply}
                            onChange={(event) => setReply(event.target.value)}
                        />
                    </label>
                    <div className="fa-buttons">
                        <button type="button" className="fa-btn" disabled={Boolean(busy)} onClick={() => setReply(null)}>
                            Cancel
                        </button>
                        <button type="button" className="fa-btn is-primary" disabled={Boolean(busy) || !reply.trim()} onClick={sendReply}>
                            {byPhone ? (busy === 'reply' ? 'Saving…' : 'Save') : (busy === 'reply' ? 'Sending…' : 'Send reply')}
                        </button>
                    </div>
                    {/* Here, not at the end of the card: on a phone that is below the screen. */}
                    {replyError ? <p className="fa-error" role="alert">{replyError}</p> : null}
                </div>
            ) : null}

            {canDecide || canCall ? (
                <div className="fa-actions">
                    {canDecide && isEmailContact(item.contact) ? (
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
                    {canDecide ? (
                        <div className="fa-buttons">
                            {item.review_status === 'pending' ? (
                                <button type="button" className="fa-btn" disabled={Boolean(busy)} onClick={() => decide('dismiss')}>
                                    Dismiss
                                </button>
                            ) : null}
                            <button type="button" className="fa-btn is-primary" disabled={Boolean(busy)} onClick={() => decide('adopt')}>
                                {busy === 'review' ? 'Saving…' : `Adopt · +${reviewCredits} credits`}
                            </button>
                        </div>
                    ) : null}
                    {canCall ? (
                        <div className="fa-buttons">
                            <span className="fa-call-hint">Set up the call through the contact above, then:</span>
                            {item.interview_status === 'requested' ? (
                                <button type="button" className="fa-btn" disabled={Boolean(busy)} onClick={() => call('skip')}>
                                    No call
                                </button>
                            ) : null}
                            <button type="button" className="fa-btn is-primary" disabled={Boolean(busy)} onClick={() => call('done')}>
                                {busy === 'call' ? 'Saving…' : `Call done · +${interviewCredits} credits`}
                            </button>
                        </div>
                    ) : null}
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
            const before = prev.items.find((row) => rowKey(row) === rowKey(item));
            const counts = { ...prev.counts };
            countKeys(before).forEach((key) => {
                if (counts[key] !== undefined) counts[key] = Math.max(0, counts[key] - 1);
            });
            countKeys(item).forEach((key) => {
                if (counts[key] !== undefined) counts[key] += 1;
            });
            return { ...prev, counts, items: prev.items.map((row) => (rowKey(row) === rowKey(item) ? item : row)) };
        });
    };

    return (
        <div className="feedback-admin">
            <main className="fa-main">
                <h1>Feedback review</h1>
                <p className="fa-intro">
                    Readers’ comments on answers, and their suggestions, oldest first. Adopting one adds {page?.review_credits ?? 50} credits
                    to the reader’s account and sends a thank-you to an email contact. We aim to review within {REVIEW_HOURS} hours.
                    Readers who offered a short call are under Calls: set it up through their contact, then mark it
                    done to add {page?.interview_credits ?? 100} credits. You can reply to anyone who agreed to be
                    contacted; each card lists who replied or decided, and when.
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
                    <p className="fa-muted">
                        {tab === 'pending' ? 'Nothing to review.' : tab === 'calls' ? 'No calls to set up.' : 'None yet.'}
                    </p>
                ) : null}
                {state === 'ready' ? (
                    <div className="fa-list">
                        {page.items.map((item) => (
                            <FeedbackCard
                                key={rowKey(item)}
                                item={item}
                                reviewCredits={page.review_credits}
                                interviewCredits={page.interview_credits ?? 0}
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
