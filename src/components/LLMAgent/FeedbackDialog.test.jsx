/**
 * The feedback dialog (2026-12-09): a written comment earns credits, stars alone do not, and the
 * reader chooses how the team may reach them; a backend without rewards gets the old dialog.
 */
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

import FeedbackDialog, { introText, submittedText } from './FeedbackDialog';
import { fetchFeedbackReward, submitChatFeedback } from '../../service/Feedback';

jest.mock('../../service/Feedback', () => {
    const actual = jest.requireActual('../../service/Feedback');
    return { ...actual, fetchFeedbackReward: jest.fn(), submitChatFeedback: jest.fn() };
});

const TERMS = {
    enabled: true,
    instantCredits: 5,
    minCommentChars: 20,
    monthlyLimit: 10,
    rewardsLeft: 10,
    reviewCredits: 50,
    reviewHours: 48,
    accountEmail: 'reader@example.com',
    existing: null,
};
const COMMENT = 'The answer missed the 2023 follow-up trial.';

const open = (props = {}) => {
    const onSubmitted = jest.fn();
    const onClose = jest.fn();
    render(
        <FeedbackDialog open historyId={7} messageId={42} onClose={onClose} onSubmitted={onSubmitted} {...props} />,
    );
    return { onSubmitted, onClose };
};

const rate = (stars) => fireEvent.click(screen.getByRole('button', { name: `Rate ${stars} star${stars > 1 ? 's' : ''}` }));
const comment = (text) => fireEvent.change(screen.getByRole('textbox', { name: 'Your comment' }), { target: { value: text } });
const submitButton = () => screen.getByRole('button', { name: 'Submit feedback' });

beforeEach(() => {
    fetchFeedbackReward.mockReset();
    submitChatFeedback.mockReset();
});

test('a written comment earns credits, and the account email is the default contact', async () => {
    fetchFeedbackReward.mockResolvedValue(TERMS);
    submitChatFeedback.mockResolvedValue({
        ok: true, credits_granted: 5, reward_reason: 'granted', review_status: 'pending', updated: false,
    });
    const { onSubmitted } = open();
    expect(await screen.findByText('Rate this answer. Write a sentence or more about it and get 5 free credits.')).toBeInTheDocument();
    expect(fetchFeedbackReward).toHaveBeenCalledWith({ historyId: 7, messageId: 42 });

    rate(4);
    comment('Too short');
    expect(screen.getByTestId('feedback-progress')).toHaveTextContent('9/20 characters to get 5 credits');
    comment(COMMENT);
    expect(screen.getByTestId('feedback-progress')).toHaveTextContent('You’ll get 5 credits for this comment.');

    expect(screen.getByText('May we contact you about it?')).toBeInTheDocument();
    expect(screen.getByText(/we’ll add 50 more credits/)).toBeInTheDocument();
    expect(screen.getByText(/within 48 hours; weekends may take longer/)).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Email me at reader@example.com' })).toBeChecked();

    fireEvent.click(submitButton());
    await waitFor(() => expect(onSubmitted).toHaveBeenCalled());
    expect(submitChatFeedback).toHaveBeenCalledWith({
        sessionId: 7, messageId: 42, rating: 4, feedback: COMMENT,
        contactMethod: 'account_email', contactValue: '',
    });
    expect(onSubmitted).toHaveBeenCalledWith({
        text: 'Thanks! 5 credits added to your account. Our team will review your suggestion.',
        creditsGranted: 5,
    });
});

test('stars alone ask nothing about contact and send none', async () => {
    fetchFeedbackReward.mockResolvedValue(TERMS);
    submitChatFeedback.mockResolvedValue({ ok: true, credits_granted: 0, reward_reason: 'too_short' });
    const { onSubmitted } = open();
    await screen.findByTestId('feedback-progress');
    expect(submitButton()).toBeDisabled();
    rate(5);
    expect(screen.queryByText('May we contact you about it?')).not.toBeInTheDocument();
    fireEvent.click(submitButton());
    await waitFor(() => expect(onSubmitted).toHaveBeenCalledWith({ text: 'Thanks for your feedback.', creditsGranted: 0 }));
    expect(submitChatFeedback.mock.calls[0][0].contactMethod).toBe('none');
});

test('another email or a phone number must be valid before it can be sent', async () => {
    fetchFeedbackReward.mockResolvedValue(TERMS);
    submitChatFeedback.mockResolvedValue({ ok: true, credits_granted: 5, review_status: 'pending' });
    open();
    await screen.findByTestId('feedback-progress');
    rate(3);
    comment(COMMENT);

    fireEvent.click(screen.getByRole('radio', { name: 'Email me at another address' }));
    const email = screen.getByRole('textbox', { name: 'Email address' });
    fireEvent.change(email, { target: { value: 'not-an-email' } });
    expect(submitButton()).toBeDisabled();
    fireEvent.change(email, { target: { value: 'me@lab.org' } });
    expect(submitButton()).toBeEnabled();

    fireEvent.click(screen.getByRole('radio', { name: 'Text me' }));
    const phone = screen.getByRole('textbox', { name: 'Phone number' });
    fireEvent.change(phone, { target: { value: '123' } });
    expect(submitButton()).toBeDisabled();
    fireEvent.change(phone, { target: { value: '+1 (734) 555-0100' } });
    expect(submitButton()).toBeEnabled();

    fireEvent.click(submitButton());
    await waitFor(() => expect(submitChatFeedback).toHaveBeenCalled());
    expect(submitChatFeedback.mock.calls[0][0]).toMatchObject({ contactMethod: 'phone', contactValue: '+1 (734) 555-0100' });
});

test('"Don’t contact me" is a choice', async () => {
    fetchFeedbackReward.mockResolvedValue(TERMS);
    submitChatFeedback.mockResolvedValue({ ok: true });
    open();
    await screen.findByTestId('feedback-progress');
    rate(2);
    comment(COMMENT);
    fireEvent.click(screen.getByRole('radio', { name: 'Don’t contact me' }));
    fireEvent.click(submitButton());
    await waitFor(() => expect(submitChatFeedback).toHaveBeenCalled());
    expect(submitChatFeedback.mock.calls[0][0]).toMatchObject({ contactMethod: 'none', contactValue: '' });
});

test('an answer already rewarded is prefilled and promises nothing more', async () => {
    fetchFeedbackReward.mockResolvedValue({
        ...TERMS,
        rewardsLeft: 9,
        existing: {
            rating: 2, feedback: COMMENT, contactMethod: 'other_email', contactValue: 'me@lab.org',
            creditsGranted: 5, reviewStatus: 'pending',
        },
    });
    open();
    expect(await screen.findByText('You got 5 credits for your feedback on this answer. You can still change it.')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Your comment' })).toHaveValue(COMMENT);
    expect(screen.getByRole('radio', { name: 'Email me at another address' })).toBeChecked();
    expect(screen.getByRole('textbox', { name: 'Email address' })).toHaveValue('me@lab.org');
    expect(screen.queryByTestId('feedback-progress')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Rate 2 stars' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Rate 3 stars' })).toHaveAttribute('aria-pressed', 'false');
});

test('a backend without rewards gets the old dialog', async () => {
    fetchFeedbackReward.mockResolvedValue(null);
    submitChatFeedback.mockResolvedValue({ ok: true, message: 'Feedback submitted' });
    const { onSubmitted } = open();
    await waitFor(() => expect(fetchFeedbackReward).toHaveBeenCalled());
    expect(screen.getByTestId('feedback-intro')).toHaveTextContent('Your feedback helps us improve GLKB.');
    rate(4);
    comment(COMMENT);
    expect(screen.queryByText('May we contact you about it?')).not.toBeInTheDocument();
    expect(screen.queryByTestId('feedback-progress')).not.toBeInTheDocument();
    fireEvent.click(submitButton());
    await waitFor(() => expect(onSubmitted).toHaveBeenCalled());
    expect(submitChatFeedback.mock.calls[0][0].contactMethod).toBeUndefined();
});

test('an answer with no row id cannot earn, and says nothing about credits', async () => {
    fetchFeedbackReward.mockResolvedValue(TERMS);
    open({ messageId: undefined });
    await waitFor(() => expect(fetchFeedbackReward).toHaveBeenCalledWith({ historyId: 7, messageId: null }));
    expect(screen.getByTestId('feedback-intro')).toHaveTextContent('Your feedback helps us improve GLKB.');
});

test('a failed submission says why and keeps the dialog open', async () => {
    fetchFeedbackReward.mockResolvedValue(TERMS);
    submitChatFeedback.mockRejectedValue({ response: { status: 404, data: { detail: 'Answer not found' } } });
    const { onSubmitted } = open();
    await screen.findByTestId('feedback-progress');
    rate(1);
    fireEvent.click(submitButton());
    expect(await screen.findByRole('alert')).toHaveTextContent('This answer could not be found. Reload the conversation and try again.');
    expect(onSubmitted).not.toHaveBeenCalled();
    expect(submitButton()).toBeEnabled();
});

test('the wording after submitting', () => {
    expect(submittedText({ credits_granted: 5 })).toBe('Thanks! 5 credits added to your account.');
    expect(submittedText({ reward_reason: 'limit_reached', review_status: 'pending' }))
        .toBe('Thanks for your feedback. You’ve used this month’s feedback rewards.');
    expect(submittedText({ updated: true, review_status: 'pending' })).toBe('Feedback updated.');
    expect(submittedText({ review_status: 'pending' })).toBe('Thanks! Our team will review your suggestion.');
    expect(submittedText({})).toBe('Thanks for your feedback.');
});

test('the month’s rewards used up', () => {
    const text = introText({ ...TERMS, rewardsLeft: 0 }, { canEarn: false, alreadyRewarded: false });
    expect(text).toBe('Your feedback helps us improve GLKB. You’ve used this month’s 10 feedback rewards, and we still read every comment.');
});
