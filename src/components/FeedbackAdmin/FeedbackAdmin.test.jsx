/**
 * The team's feedback queue (2026-12-09; calls 2026-12-10): operators only, oldest first, adopt
 * or dismiss; a call the reader offered is marked done (credits) or "No call".
 */
import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';

import FeedbackAdmin, { adoptedText, callDoneText, contactText, historyText, hoursSince } from './index';
import { listFeedbackForReview, markInterview, replyToFeedback, reviewFeedback } from '../../service/Feedback';

jest.mock('../../service/Feedback', () => {
    const actual = jest.requireActual('../../service/Feedback');
    return {
        ...actual, listFeedbackForReview: jest.fn(), reviewFeedback: jest.fn(), markInterview: jest.fn(),
        replyToFeedback: jest.fn(),
    };
});

const ITEM = {
    id: 3,
    created_at: '2026-12-08T10:00:00Z',
    updated_at: '2026-12-08T10:00:00Z',
    user_id: 9,
    user_email: 'reader@example.com',
    rating: 2,
    feedback: 'The answer missed the 2023 trial.',
    contact: { method: 'account_email', value: 'reader@example.com' },
    history_id: 11,
    pair_index: 0,
    question: 'What does BRCA1 do?',
    answer: 'BRCA1 repairs DNA.',
    instant_credits: 5,
    review_status: 'pending',
    reviewed_by: null,
    reviewed_at: null,
    review_credits: 0,
    review_note: null,
    reply_message: null,
    notified_at: null,
    interview_status: null,
    interview_credits: 0,
    interviewed_by: null,
    interviewed_at: null,
};

const PAGE = {
    items: [ITEM],
    total: 1,
    limit: 50,
    offset: 0,
    counts: { pending: 1, adopted: 0, dismissed: 0, calls: 0, called: 0 },
    review_credits: 50,
    interview_credits: 100,
};

beforeEach(() => {
    listFeedbackForReview.mockReset();
    reviewFeedback.mockReset();
    markInterview.mockReset();
    replyToFeedback.mockReset();
});

test('lists the comments with their answer and contact, and adopts one', async () => {
    listFeedbackForReview.mockResolvedValue(PAGE);
    reviewFeedback.mockResolvedValue({
        credits_granted: 50,
        email_sent: true,
        item: { ...ITEM, review_status: 'adopted', review_credits: 50, reviewed_by: 'op@glkb.org', notified_at: '2026-12-09T00:00:00Z' },
    });
    render(<FeedbackAdmin />);
    const card = await screen.findByRole('article', { name: 'Feedback 3' });
    expect(listFeedbackForReview).toHaveBeenCalledWith({ status: 'pending', limit: 50, offset: 0 });
    expect(within(card).getByText('The answer missed the 2023 trial.')).toBeInTheDocument();
    expect(within(card).getByText('Email: reader@example.com')).toBeInTheDocument();
    expect(within(card).getByText('What does BRCA1 do?')).toBeInTheDocument();
    expect(within(card).getByText('+5 at once')).toBeInTheDocument();

    fireEvent.change(within(card).getByPlaceholderText('We’re adding this in the next release.'), { target: { value: 'Coming in January.' } });
    fireEvent.click(within(card).getByRole('button', { name: 'Adopt · +50 credits' }));
    expect(await within(card).findByRole('status')).toHaveTextContent('50 credits granted. Thank-you email sent to reader@example.com.');
    expect(reviewFeedback).toHaveBeenCalledWith(3, { decision: 'adopt', note: '', message: 'Coming in January.' });
    expect(within(card).getByText('Adopted · +50')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Adopted/ })).toHaveTextContent('1');
});

test('dismissing', async () => {
    listFeedbackForReview.mockResolvedValue(PAGE);
    reviewFeedback.mockResolvedValue({ credits_granted: 0, email_sent: false, item: { ...ITEM, review_status: 'dismissed', reviewed_by: 'op@glkb.org' } });
    render(<FeedbackAdmin />);
    const card = await screen.findByRole('article', { name: 'Feedback 3' });
    fireEvent.change(within(card).getByRole('textbox', { name: /Internal note/ }), { target: { value: 'dup of #2' } });
    fireEvent.click(within(card).getByRole('button', { name: 'Dismiss' }));
    expect(await within(card).findByRole('status')).toHaveTextContent('Dismissed.');
    expect(reviewFeedback).toHaveBeenCalledWith(3, { decision: 'dismiss', note: 'dup of #2', message: '' });
});

test('anyone not on the team is told so', async () => {
    listFeedbackForReview.mockRejectedValue({ response: { status: 403 } });
    render(<FeedbackAdmin />);
    expect(await screen.findByRole('alert')).toHaveTextContent('This page is for the GLKB team.');
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
});

test('switching tabs loads that status', async () => {
    listFeedbackForReview.mockResolvedValue({ ...PAGE, items: [], total: 0 });
    render(<FeedbackAdmin />);
    expect(await screen.findByText('Nothing to review.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'All' }));
    await waitFor(() => expect(listFeedbackForReview).toHaveBeenLastCalledWith({ status: 'all', limit: 50, offset: 0 }));
    expect(await screen.findByText('None yet.')).toBeInTheDocument();
});

test('the helpers', () => {
    expect(contactText({ method: 'phone', value: '7345550100' })).toBe('Text: 7345550100');
    expect(contactText({ method: null })).toBe('Does not want to be contacted');
    expect(adoptedText({ credits_granted: 50, email_sent: false, item: { contact: { method: 'phone', value: '7345550100' } } }))
        .toBe('50 credits granted. Text them at 7345550100.');
    expect(adoptedText({ credits_granted: 50, email_sent: false, item: { contact: { method: 'other_email', value: 'a@b.org' } } }))
        .toBe('50 credits granted. The email could not be sent; write to a@b.org yourself.');
    expect(adoptedText({ credits_granted: 50, email_sent: false, item: { contact: { method: null } } }))
        .toBe('50 credits granted. They chose not to be contacted.');
    expect(hoursSince('2026-12-08T10:00:00Z', Date.parse('2026-12-10T12:30:00Z'))).toBe(50);
});

test('a call the reader offered: set it up, then mark it done', async () => {
    const offered = {
        ...ITEM,
        feedback: '',
        review_status: null,
        instant_credits: 0,
        interview_status: 'requested',
        contact: { method: 'phone', value: '+1 734 555 0100' },
    };
    listFeedbackForReview.mockResolvedValue({
        ...PAGE, items: [offered], counts: { ...PAGE.counts, pending: 0, calls: 1 },
    });
    markInterview.mockResolvedValue({
        credits_granted: 100,
        email_sent: false,
        item: { ...offered, interview_status: 'done', interview_credits: 100, interviewed_by: 'op@glkb.org', interviewed_at: '2026-12-10T00:00:00Z' },
    });
    render(<FeedbackAdmin />);
    fireEvent.click(await screen.findByRole('tab', { name: /Calls/ }));
    await waitFor(() => expect(listFeedbackForReview).toHaveBeenLastCalledWith({ status: 'calls', limit: 50, offset: 0 }));
    const card = await screen.findByRole('article', { name: 'Feedback 3' });
    expect(within(card).getByText('Open to a call')).toBeInTheDocument();
    expect(within(card).getByText('Text: +1 734 555 0100')).toBeInTheDocument();
    // Stars only: nothing to adopt, only the call.
    expect(within(card).queryByRole('button', { name: /Adopt/ })).not.toBeInTheDocument();
    fireEvent.click(within(card).getByRole('button', { name: 'Call done · +100 credits' }));
    await waitFor(() => expect(markInterview).toHaveBeenCalledWith(3, { decision: 'done', note: '' }));
    expect(await within(card).findByRole('status')).toHaveTextContent('100 credits granted. Text them at +1 734 555 0100 to say thanks.');
    expect(within(card).getByText('Call done · +100')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Calls/ })).toHaveTextContent('Calls0');
});

test('"No call" closes the offer without credits', async () => {
    const offered = { ...ITEM, interview_status: 'requested' };
    listFeedbackForReview.mockResolvedValue({ ...PAGE, items: [offered] });
    markInterview.mockResolvedValue({ credits_granted: 0, email_sent: false, item: { ...offered, interview_status: 'skipped' } });
    render(<FeedbackAdmin />);
    const card = await screen.findByRole('article', { name: 'Feedback 3' });
    // A comment AND a call: both decisions are offered.
    expect(within(card).getByRole('button', { name: 'Adopt · +50 credits' })).toBeInTheDocument();
    fireEvent.click(within(card).getByRole('button', { name: 'No call' }));
    await waitFor(() => expect(markInterview).toHaveBeenCalledWith(3, { decision: 'skip', note: '' }));
    expect(await within(card).findByText('No call.')).toBeInTheDocument();
});

test('the call helper', () => {
    expect(callDoneText({ credits_granted: 100, email_sent: true, item: { contact: { method: 'account_email', value: 'a@b.org' } } }))
        .toBe('100 credits granted. Thank-you email sent to a@b.org.');
    expect(callDoneText({ credits_granted: 100, email_sent: false, item: { contact: { method: 'other_email', value: 'a@b.org' } } }))
        .toBe('100 credits granted.');
});

test('a suggestion with the same id as a feedback is its own row, reviewed at its own path', async () => {
    const suggestion = {
        ...ITEM, kind: 'suggestion', rating: null, pair_index: null, question: null, answer: null, instant_credits: 0,
        feedback: 'Let me export to Word.', history_id: null, page: '/library',
        contact: { method: null, value: null }, user_email: 'asker@example.com',
    };
    listFeedbackForReview.mockResolvedValue({
        ...PAGE, items: [{ ...ITEM, kind: 'feedback' }, suggestion], total: 2, counts: { ...PAGE.counts, pending: 2 },
    });
    reviewFeedback.mockResolvedValue({
        credits_granted: 50, email_sent: false, item: { ...suggestion, review_status: 'adopted', review_credits: 50 },
    });
    render(<FeedbackAdmin />);
    const card = await screen.findByRole('article', { name: 'Suggestion 3' });
    expect(within(card).getByText('Sent from /library')).toBeInTheDocument();
    expect(within(card).getByText('Not asked about contact')).toBeInTheDocument();
    expect(within(card).queryByLabelText(/of 5 stars/)).not.toBeInTheDocument();
    fireEvent.click(within(card).getByRole('button', { name: 'Adopt · +50 credits' }));
    expect(await screen.findByText('50 credits granted. No email: they were not asked if we may write.')).toBeInTheDocument();
    expect(reviewFeedback).toHaveBeenCalledWith(3, expect.objectContaining({ kind: 'suggestion', decision: 'adopt' }));
    const other = screen.getByRole('article', { name: 'Feedback 3' });
    expect(within(other).queryByText(/Adopted/)).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /To review/ })).toHaveTextContent('1');
});

const REPLIED = { action: 'reply', by: 'ann@glkb.org', at: '2027-01-01T22:09:00', message: 'We added the trial.', credits: 0, email_sent: true };

test('replying: emailed once, then listed with who and when', async () => {
    listFeedbackForReview.mockResolvedValue({ ...PAGE, items: [{ ...ITEM, history: [] }] });
    replyToFeedback.mockResolvedValue({ email_sent: true, item: { ...ITEM, history: [REPLIED] } });
    render(<FeedbackAdmin />);
    const card = await screen.findByRole('article', { name: 'Feedback 3' });
    fireEvent.click(within(card).getByRole('button', { name: 'Reply' }));
    const box = within(card).getByRole('textbox', { name: 'Your reply, emailed to reader@example.com from the GLKB team' });
    const send = within(card).getByRole('button', { name: 'Send reply' });
    expect(send).toBeDisabled();
    fireEvent.change(box, { target: { value: '  We added the trial. ' } });
    fireEvent.click(send);
    fireEvent.click(send);
    expect(await within(card).findByRole('status')).toHaveTextContent('Reply sent to reader@example.com.');
    expect(replyToFeedback).toHaveBeenCalledTimes(1);
    expect(replyToFeedback).toHaveBeenCalledWith(3, { kind: undefined, by: 'email', message: 'We added the trial.' });
    const history = within(card).getByRole('list', { name: 'History' });
    expect(history).toHaveTextContent(/Replied by ann@glkb\.org · Jan 1, 2027.* · email sent/);
    expect(history).toHaveTextContent('We added the trial.');
    expect(within(card).queryByRole('button', { name: 'Send reply' })).not.toBeInTheDocument();
    // Still waiting for a decision, and the count did not move.
    expect(within(card).getByRole('button', { name: 'Adopt · +50 credits' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /To review/ })).toHaveTextContent('1');
});

test('a reply that could not be sent keeps the words in the box', async () => {
    listFeedbackForReview.mockResolvedValue({ ...PAGE, items: [{ ...ITEM, history: [] }] });
    replyToFeedback.mockResolvedValueOnce({ email_sent: false, item: { ...ITEM, history: [{ ...REPLIED, email_sent: false }] } });
    replyToFeedback.mockRejectedValueOnce({ response: { status: 409, data: { detail: 'This reply was already sent.' } } });
    render(<FeedbackAdmin />);
    const card = await screen.findByRole('article', { name: 'Feedback 3' });
    fireEvent.click(within(card).getByRole('button', { name: 'Reply' }));
    fireEvent.change(within(card).getByRole('textbox', { name: /Your reply/ }), { target: { value: 'Hello' } });
    fireEvent.click(within(card).getByRole('button', { name: 'Send reply' }));
    expect(await within(card).findByRole('alert')).toHaveTextContent('The email could not be sent. Try again, or write to reader@example.com yourself.');
    expect(within(card).getByRole('textbox', { name: /Your reply/ })).toHaveValue('Hello');
    expect(within(card).getByRole('list', { name: 'History' })).toHaveTextContent('email failed');
    fireEvent.click(within(card).getByRole('button', { name: 'Send reply' }));
    await waitFor(() => expect(within(card).getByRole('alert')).toHaveTextContent('This reply was already sent.'));
});

test('who can be replied to', async () => {
    const row = (id, extra) => ({ ...ITEM, id, history: [], ...extra });
    listFeedbackForReview.mockResolvedValue({
        ...PAGE,
        items: [
            row(1, { contact: { method: null, value: null } }),
            row(2, { contact: { method: 'phone', value: '7345550100' } }),
            row(4, { review_status: 'dismissed' }),
            { ...ITEM, id: 5, history: undefined, reviewed_by: 'old@glkb.org', review_status: 'dismissed' },
        ],
        total: 4,
    });
    replyToFeedback.mockResolvedValue({
        email_sent: false,
        item: row(2, { contact: { method: 'phone', value: '7345550100' }, history: [{ ...REPLIED, action: 'text', email_sent: null }] }),
    });
    render(<FeedbackAdmin />);
    await screen.findByRole('article', { name: 'Feedback 1' });
    const card = (id) => screen.getByRole('article', { name: `Feedback ${id}` });
    const reply = (id) => within(card(id)).queryByRole('button', { name: 'Reply' });
    expect(reply(1)).toBeNull(); // did not agree to be contacted
    expect(reply(4)).toBeInTheDocument(); // decided, and can still be written to
    expect(reply(5)).toBeNull(); // a backend without replies: as before
    expect(within(card(5)).getByText(/Dismissed by old@glkb.org/)).toBeInTheDocument();
    fireEvent.click(within(card(2)).getByRole('button', { name: 'Record a text' }));
    fireEvent.change(within(card(2)).getByRole('textbox', { name: /Text 7345550100 yourself/ }), { target: { value: 'Fixed.' } });
    fireEvent.click(within(card(2)).getByRole('button', { name: 'Save' }));
    expect(await within(card(2)).findByRole('status')).toHaveTextContent('Saved.');
    expect(replyToFeedback).toHaveBeenCalledWith(2, { kind: undefined, by: 'text', message: 'Fixed.' });
    expect(within(card(2)).getByRole('list', { name: 'History' })).toHaveTextContent('Texted by ann@glkb.org');
});

test('the history line', () => {
    const line = (extra) => historyText({ ...REPLIED, message: null, ...extra });
    expect(line({ action: 'adopt', credits: 50, email_sent: null })).toMatch(/^Adopted by ann@glkb\.org · .*2027.* · \+50 credits$/);
    expect(line({ action: 'dismiss', email_sent: null })).toMatch(/^Dismissed by ann@glkb\.org · [^·]*$/);
    expect(line({ email_sent: null })).toMatch(/not known if the email was sent$/);
});

test('only the button that was clicked says it is working, and an error is beside it', async () => {
    listFeedbackForReview.mockResolvedValue({ ...PAGE, items: [{ ...ITEM, history: [] }] });
    let fail;
    reviewFeedback.mockReturnValue(new Promise((resolve, reject) => { fail = reject; }));
    replyToFeedback.mockRejectedValue({ response: { status: 409, data: { detail: 'Already sent.' } } });
    render(<FeedbackAdmin />);
    const card = await screen.findByRole('article', { name: 'Feedback 3' });
    fireEvent.click(within(card).getByRole('button', { name: 'Reply' }));
    fireEvent.change(within(card).getByRole('textbox', { name: /Your reply/ }), { target: { value: 'A draft' } });
    fireEvent.click(within(card).getByRole('button', { name: /Adopt/ }));
    expect(within(card).getByRole('button', { name: 'Saving…' })).toBeDisabled();
    expect(within(card).getByRole('button', { name: 'Send reply' })).toBeDisabled();
    fail({});
    await within(card).findByRole('alert');
    fireEvent.click(within(card).getByRole('button', { name: 'Send reply' }));
    expect(await within(card).findByText('Already sent.')).toBeInTheDocument();
    const alerts = within(card).getAllByRole('alert');
    expect(alerts).toHaveLength(1);
    const adopt = within(card).getByRole('button', { name: /Adopt/ });
    expect(alerts[0].compareDocumentPosition(adopt) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(within(card).getByRole('button', { name: 'Cancel' }));
    expect(within(card).queryByRole('alert')).not.toBeInTheDocument();
});
