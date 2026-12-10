/**
 * The floating "Anything off in this answer?" card above the composer (2026-12-10, owner's ask:
 * the feedback icon alone was easy to miss, so tell the reader what feedback earns).
 *
 * Shown by the chat page (LLMAgent/index.jsx) for the latest finished answer of a saved
 * conversation, when a comment on it can still earn credits (`canEarnReward`) and the reader
 * has not closed the card for this conversation (`isNudgeDismissed`). "Give feedback" opens
 * FeedbackDialog on that answer.
 */
import React from 'react';
import { IconButton } from '@mui/material';
import { Clear as ClearIcon } from '@mui/icons-material';

import { ReactComponent as ThumbsUpDownIcon } from '../../img/llm/thumbs_up_down.svg';

const DISMISSED_KEY = 'glkb.feedbackNudge.dismissed';
const DISMISSED_MAX = 200;

const readDismissed = () => {
    try {
        const list = JSON.parse(window.localStorage.getItem(DISMISSED_KEY) || '[]');
        return Array.isArray(list) ? list.map(String) : [];
    } catch (error) {
        return [];
    }
};

/** Closed for this conversation: it stays closed there, on this browser. */
export const isNudgeDismissed = (historyId) => Boolean(historyId)
    && readDismissed().includes(String(historyId));

export const dismissNudge = (historyId) => {
    if (!historyId) return;
    try {
        const list = readDismissed().filter((id) => id !== String(historyId));
        list.push(String(historyId));
        window.localStorage.setItem(DISMISSED_KEY, JSON.stringify(list.slice(-DISMISSED_MAX)));
    } catch (error) {
        // private mode or full storage: the card simply comes back next time
    }
};

/** The card's two lines. */
export const nudgeText = (terms) => ({
    title: 'Anything off in this answer?',
    body: `Tell us in ${terms.minCommentWords} words or more and get ${terms.instantCredits} credits.`,
    call: terms.interviewCredits > 0
        ? `Open to a short call with our team? We’ll add ${terms.interviewCredits} more.`
        : '',
});

export default function FeedbackNudge({ terms, onOpen, onDismiss }) {
    if (!terms) return null;
    const text = nudgeText(terms);
    return (
        <div className="feedback-float">
            <section className="feedback-nudge" aria-label="Feedback earns credits" data-testid="feedback-nudge">
                <span className="feedback-nudge-icon" aria-hidden="true">
                    <ThumbsUpDownIcon />
                </span>
                <div className="feedback-nudge-text">
                    <p className="feedback-nudge-title">{text.title}</p>
                    <p className="feedback-nudge-body">
                        {text.body}
                        {text.call ? <> {text.call}</> : null}
                    </p>
                </div>
                <button type="button" className="feedback-nudge-cta" onClick={onOpen}>
                    Give feedback
                </button>
                <IconButton
                    className="feedback-nudge-close"
                    size="small"
                    onClick={onDismiss}
                    aria-label="Not now"
                    title="Not now"
                >
                    <ClearIcon sx={{ fontSize: 18 }} />
                </IconButton>
            </section>
        </div>
    );
}
