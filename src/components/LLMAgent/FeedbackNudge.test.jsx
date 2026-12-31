/**
 * The floating "Anything off in this answer?" card (2026-12-10): what it promises, its two
 * buttons, and that closing it keeps it closed for that conversation.
 */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import FeedbackNudge, { dismissNudge, isNudgeDismissed, nudgeText } from './FeedbackNudge';

const TERMS = { minCommentWords: 10, instantCredits: 20, interviewCredits: 100 };

beforeEach(() => window.localStorage.clear());

test('says what feedback earns, and opens or closes', () => {
    const onOpen = jest.fn();
    const onDismiss = jest.fn();
    render(<FeedbackNudge terms={TERMS} onOpen={onOpen} onDismiss={onDismiss} />);
    expect(screen.getByText('Anything off in this answer?')).toBeInTheDocument();
    expect(screen.getByTestId('feedback-nudge')).toHaveTextContent(
        'Tell us in 10 words or more and get 20 credits. Open to a short call with our team? We’ll add 100 more.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Give feedback' }));
    expect(onOpen).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
    expect(onDismiss).toHaveBeenCalled();
});

test('no call credits, no call line', () => {
    expect(nudgeText({ ...TERMS, interviewCredits: 0 }).call).toBe('');
});

test('closing it is remembered per conversation', () => {
    expect(isNudgeDismissed(7)).toBe(false);
    dismissNudge(7);
    expect(isNudgeDismissed(7)).toBe(true);
    expect(isNudgeDismissed('7')).toBe(true);
    expect(isNudgeDismissed(8)).toBe(false);
    expect(isNudgeDismissed(null)).toBe(false);
});

test('a broken store is no store', () => {
    window.localStorage.setItem('glkb.feedbackNudge.dismissed', '{not json');
    expect(isNudgeDismissed(7)).toBe(false);
    dismissNudge(7);
    expect(isNudgeDismissed(7)).toBe(true);
});
