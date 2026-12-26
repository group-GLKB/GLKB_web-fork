/**
 * The feedback dialog (2026-12-09; words and calls 2026-12-10): a written comment of 10 words
 * earns credits, stars alone do not, the reader chooses how the team may reach them and may offer
 * a call; a backend without rewards gets the old dialog.
 */
import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

import FeedbackDialog, { interviewText, introText, submittedText } from './FeedbackDialog';
import {
    canEarnReward,
    countWords,
    fetchFeedbackReward,
    submitChatFeedback,
} from '../../service/Feedback';

jest.mock('../../service/Feedback', () => {
    const actual = jest.requireActual('../../service/Feedback');
    return { ...actual, fetchFeedbackReward: jest.fn(), submitChatFeedback: jest.fn() };
});

jest.mock('../../utils/axiosConfig', () => ({ __esModule: true, default: { get: jest.fn(), post: jest.fn() } }));

const TERMS = {
    enabled: true,
    instantCredits: 20,
    minCommentWords: 10,
    monthlyLimit: 0,
    rewardsLeft: 1000000,
    reviewCredits: 50,
    interviewCredits: 100,
    reviewHours: 48,
    eligible: true,
    accountEmail: 'reader@example.com',
    existing: null,
};
// 24 words
const COMMENT = 'The answer missed the 2023 follow-up trial entirely, and the dosing section cites a paper '
    + 'that was retracted last year, so please check it.';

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
const chooseContact = () => fireEvent.click(screen.getByRole('button', { name: 'Change how we contact you' }));
const submitButton = () => screen.getByRole('button', { name: 'Submit feedback' });

beforeEach(() => {
    fetchFeedbackReward.mockReset();
    submitChatFeedback.mockReset();
});

test('a written comment earns credits, and the account email is the default contact', async () => {
    fetchFeedbackReward.mockResolvedValue(TERMS);
    submitChatFeedback.mockResolvedValue({
        ok: true, credits_granted: 20, reward_reason: 'granted', review_status: 'pending', updated: false,
    });
    const { onSubmitted } = open();
    expect(await screen.findByText('Anything off, missing or useful in this answer? Tell us in 10 words or more and get 20 free credits.')).toBeInTheDocument();
    expect(fetchFeedbackReward).toHaveBeenCalledWith({ historyId: 7, messageId: 42 });

    rate(4);
    comment('Too short -- really');
    expect(screen.getByTestId('feedback-progress')).toHaveTextContent('3/10 words to get 20 credits');
    comment(COMMENT);
    expect(screen.getByTestId('feedback-progress')).toHaveTextContent('You’ll get 20 credits for this comment.');

    expect(screen.getByTestId('feedback-contact')).toHaveTextContent('We may email you at reader@example.com.');
    expect(screen.getByText(/we’ll add 50 more credits/)).toBeInTheDocument();
    expect(screen.getByText(/reply within 48 hours; weekends may take longer/)).toBeInTheDocument();
    chooseContact();
    expect(screen.getByRole('radio', { name: 'Email me at reader@example.com' })).toBeChecked();

    fireEvent.click(submitButton());
    await waitFor(() => expect(onSubmitted).toHaveBeenCalled());
    expect(submitChatFeedback).toHaveBeenCalledWith({
        sessionId: 7, messageId: 42, rating: 4, feedback: COMMENT,
        contactMethod: 'account_email', contactValue: '', interview: false,
    });
    expect(onSubmitted).toHaveBeenCalledWith({
        text: 'Thanks! 20 credits added to your account. Our team will review your suggestion.',
        creditsGranted: 20,
    });
});

test('stars alone send the contact the dialog shows', async () => {
    fetchFeedbackReward.mockResolvedValue(TERMS);
    submitChatFeedback.mockResolvedValue({ ok: true, credits_granted: 0, reward_reason: 'too_short' });
    const { onSubmitted } = open();
    await screen.findByTestId('feedback-progress');
    expect(submitButton()).toBeDisabled();
    rate(5);
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    expect(screen.getByTestId('feedback-contact')).toHaveTextContent('We may email you at reader@example.com.');
    fireEvent.click(submitButton());
    await waitFor(() => expect(onSubmitted).toHaveBeenCalledWith({ text: 'Thanks for your feedback.', creditsGranted: 0 }));
    expect(submitChatFeedback.mock.calls[0][0].contactMethod).toBe('account_email');
});

test('another email or a phone number must be valid before it can be sent', async () => {
    fetchFeedbackReward.mockResolvedValue(TERMS);
    submitChatFeedback.mockResolvedValue({ ok: true, credits_granted: 20, review_status: 'pending' });
    open();
    await screen.findByTestId('feedback-progress');
    rate(3);
    comment(COMMENT);

    chooseContact();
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
    chooseContact();
    fireEvent.click(screen.getByRole('radio', { name: 'Don’t contact me' }));
    expect(screen.getByTestId('feedback-contact')).toHaveTextContent('We won’t contact you about this.');
    fireEvent.click(submitButton());
    await waitFor(() => expect(submitChatFeedback).toHaveBeenCalled());
    expect(submitChatFeedback.mock.calls[0][0]).toMatchObject({ contactMethod: 'none', contactValue: '' });
});

test('an answer already rewarded is prefilled and promises nothing more', async () => {
    fetchFeedbackReward.mockResolvedValue({
        ...TERMS,
        existing: {
            rating: 2, feedback: COMMENT, contactMethod: 'other_email', contactValue: 'me@lab.org',
            creditsGranted: 5, reviewStatus: 'pending',
        },
    });
    open();
    // What this answer earned when it was sent, not what one earns today.
    expect(await screen.findByText('You got 5 credits for your feedback on this answer. You can still change it.')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Your comment' })).toHaveValue(COMMENT);
    expect(screen.getByTestId('feedback-contact')).toHaveTextContent('We may email you at me@lab.org.');
    chooseContact();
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
    await waitFor(() => expect(screen.getByTestId('feedback-intro')).toHaveTextContent('Your feedback helps us improve GLKB.'));
    rate(4);
    comment(COMMENT);
    await waitFor(() => expect(screen.queryByTestId('feedback-contact')).not.toBeInTheDocument());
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
    expect(submittedText({ credits_granted: 20 })).toBe('Thanks! 20 credits added to your account.');
    expect(submittedText({ reward_reason: 'limit_reached', review_status: 'pending' }))
        .toBe('Thanks for your feedback. You’ve used this month’s feedback rewards.');
    expect(submittedText({ updated: true, review_status: 'pending' })).toBe('Feedback updated.');
    expect(submittedText({ review_status: 'pending' })).toBe('Thanks! Our team will review your suggestion.');
    expect(submittedText({})).toBe('Thanks for your feedback.');
});

test('the month’s rewards used up', () => {
    const text = introText({ ...TERMS, monthlyLimit: 10, rewardsLeft: 0 }, { canEarn: false, alreadyRewarded: false });
    expect(text).toBe('Your feedback helps us improve GLKB. You’ve used this month’s 10 feedback rewards, and we still read every comment.');
});

test('offering a call needs a way to reach the reader, and says what it earns', async () => {
    fetchFeedbackReward.mockResolvedValue({ ...TERMS, accountEmail: '' });
    submitChatFeedback.mockResolvedValue({ ok: true, credits_granted: 0, reward_reason: 'too_short', interview_status: 'requested' });
    const { onSubmitted } = open();
    await screen.findByTestId('feedback-call');
    expect(screen.getByText('We’ll add 100 credits after the call.')).toBeInTheDocument();
    rate(5);
    // Stars only: nothing about contact yet.
    expect(screen.queryByRole('radio', { name: 'Text me' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('checkbox', { name: 'I’m open to a short call with the GLKB team' }));
    // No account email to offer: the choices open by themselves, and an address must be filled in.
    expect(screen.getByTestId('feedback-contact')).toHaveTextContent('Which address should we email?');
    expect(screen.getByRole('radio', { name: 'Email me at another address' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Don’t contact me' })).toBeDisabled();
    expect(submitButton()).toBeDisabled();
    fireEvent.change(screen.getByRole('textbox', { name: 'Email address' }), { target: { value: 'me@lab.org' } });
    expect(submitButton()).toBeEnabled();

    fireEvent.click(submitButton());
    await waitFor(() => expect(onSubmitted).toHaveBeenCalled());
    expect(submitChatFeedback.mock.calls[0][0]).toMatchObject({
        rating: 5, feedback: '', contactMethod: 'other_email', contactValue: 'me@lab.org', interview: true,
    });
    expect(onSubmitted.mock.calls[0][0].text).toBe('Thanks for your feedback. We’ll be in touch to set up a call.');
});

test('unticking the call lets "Don’t contact me" back', async () => {
    fetchFeedbackReward.mockResolvedValue(TERMS);
    open();
    await screen.findByTestId('feedback-call');
    const box = screen.getByRole('checkbox', { name: 'I’m open to a short call with the GLKB team' });
    chooseContact();
    fireEvent.click(box);
    expect(screen.getByTestId('feedback-contact')).toHaveTextContent('We’ll email you at reader@example.com.');
    expect(screen.getByRole('radio', { name: 'Don’t contact me' })).toBeDisabled();
    fireEvent.click(box);
    expect(screen.getByRole('radio', { name: 'Don’t contact me' })).toBeEnabled();
});

test('a call already held is shown, not offered again', async () => {
    fetchFeedbackReward.mockResolvedValue({
        ...TERMS,
        existing: {
            rating: 4, feedback: COMMENT, contactMethod: 'account_email', contactValue: '',
            creditsGranted: 20, reviewStatus: 'pending', interviewStatus: 'done',
        },
    });
    open();
    const box = await screen.findByRole('checkbox', { name: 'You talked with our team. Thank you!' });
    expect(box).toBeChecked();
    expect(box).toBeDisabled();
    expect(interviewText(TERMS, 'done').note).toBe('');
    // The call is over: contact is theirs to change again.
    expect(screen.getByTestId('feedback-contact')).toHaveTextContent('We may email you at reader@example.com.');
    chooseContact();
    expect(screen.getByRole('radio', { name: 'Don’t contact me' })).toBeEnabled();
});

test('a free conversation promises no credits', async () => {
    fetchFeedbackReward.mockResolvedValue({ ...TERMS, eligible: false });
    open();
    expect(await screen.findByText('Your feedback helps us improve GLKB. Feedback on free example answers doesn’t earn credits.'))
        .toBeInTheDocument();
    expect(screen.queryByTestId('feedback-progress')).not.toBeInTheDocument();
});

test('words are counted as the backend counts them', () => {
    expect(countWords('')).toBe(0);
    expect(countWords('follow-up 2023 don’t')).toBe(3);
    expect(countWords('good -- ... stuff !!')).toBe(2);
    expect(countWords('这个回答漏掉了随访试验')).toBe(11);
    expect(countWords('BRCA1 的功能')).toBe(4);
    expect(countWords('한국어 문장 입니다')).toBe(3);
});

test('when a comment can earn', () => {
    expect(canEarnReward(TERMS)).toBe(true);
    expect(canEarnReward(null)).toBe(false);
    expect(canEarnReward({ ...TERMS, eligible: false })).toBe(false);
    expect(canEarnReward({ ...TERMS, eligible: null })).toBe(true);
    expect(canEarnReward({ ...TERMS, rewardsLeft: 0 })).toBe(false);
    expect(canEarnReward({ ...TERMS, existing: { creditsGranted: 20 } })).toBe(false);
    expect(canEarnReward({ ...TERMS, enabled: false })).toBe(false);
});

test('typing brings nothing new into the dialog, and neither does clearing it', async () => {
    fetchFeedbackReward.mockResolvedValue(TERMS);
    open();
    await screen.findByTestId('feedback-progress');
    const count = () => screen.getByRole('dialog').querySelectorAll('*').length;
    const before = count();
    comment('T');
    expect(count()).toBe(before);
    comment('');
    expect(count()).toBe(before);
});

test('what was typed before the terms arrived is kept', async () => {
    let answer;
    fetchFeedbackReward.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    open();
    expect(screen.queryByTestId('feedback-progress')).not.toBeInTheDocument();
    comment('Typed first');
    await act(async () => answer({ ...TERMS, existing: { rating: 2, feedback: 'Older words', contactMethod: 'none', creditsGranted: 0 } }));
    expect(screen.getByRole('textbox', { name: 'Your comment' })).toHaveValue('Typed first');
});

test('a star clicked before the terms arrive does not hide the stored comment', async () => {
    let answer;
    fetchFeedbackReward.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    submitChatFeedback.mockResolvedValue({ ok: true, updated: true });
    open();
    rate(5);
    await act(async () => answer({
        ...TERMS,
        existing: { rating: 2, feedback: COMMENT, contactMethod: 'phone', contactValue: '7345550100', creditsGranted: 20 },
    }));
    expect(screen.getByRole('textbox', { name: 'Your comment' })).toHaveValue(COMMENT);
    fireEvent.click(submitButton());
    await waitFor(() => expect(submitChatFeedback).toHaveBeenCalled());
    expect(submitChatFeedback.mock.calls[0][0]).toMatchObject({
        rating: 5, feedback: COMMENT, contactMethod: 'phone', contactValue: '7345550100',
    });
});

test('a call the team decided against is not offered again', async () => {
    fetchFeedbackReward.mockResolvedValue({
        ...TERMS,
        existing: {
            rating: 4, feedback: COMMENT, contactMethod: 'account_email', contactValue: '',
            creditsGranted: 20, reviewStatus: 'pending', interviewStatus: 'skipped',
        },
    });
    open();
    await screen.findByText(/You got 20 credits/);
    await waitFor(() => expect(screen.queryByRole('checkbox')).not.toBeInTheDocument());
});

test('terms that never arrive leave the plain sentence, not a blank', () => {
    jest.useFakeTimers();
    fetchFeedbackReward.mockReturnValue(new Promise(() => {}));
    open();
    expect(screen.getByTestId('feedback-intro')).not.toBeVisible();
    act(() => { jest.advanceTimersByTime(1500); });
    expect(screen.getByTestId('feedback-intro')).toBeVisible();
    expect(screen.getByTestId('feedback-intro')).toHaveTextContent('Your feedback helps us improve GLKB.');
    jest.useRealTimers();
});

test('a comment without stars says what is missing', async () => {
    fetchFeedbackReward.mockResolvedValue(TERMS);
    open();
    await screen.findByTestId('feedback-progress');
    const hint = screen.getByTestId('feedback-hint');
    expect(hint).toBeEmptyDOMElement();
    comment(COMMENT);
    expect(hint).toHaveTextContent('Choose a star rating to send.');
    expect(submitButton()).toBeDisabled();
    rate(4);
    expect(hint).toBeEmptyDOMElement();
    expect(submitButton()).toBeEnabled();
    chooseContact();
    fireEvent.click(screen.getByRole('radio', { name: 'Text me' }));
    expect(hint).toHaveTextContent('Enter a valid phone number.');
});

test('no monthly limit is read as rewards left', async () => {
    const { default: axios } = jest.requireMock('../../utils/axiosConfig');
    const { fetchFeedbackReward: read } = jest.requireActual('../../service/Feedback');
    axios.get.mockResolvedValue({ data: {
        enabled: true, instant_credits: 20, min_comment_words: 10, monthly_limit: null, rewards_left: 1000000,
    } });
    const terms = await read({});
    expect(terms).toMatchObject({ instantCredits: 20, minCommentWords: 10, monthlyLimit: 0, rewardsLeft: 1000000 });
    expect(canEarnReward(terms)).toBe(true);
});
