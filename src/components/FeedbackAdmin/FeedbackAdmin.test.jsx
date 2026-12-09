/**
 * The team's feedback queue (2026-12-09): operators only, oldest first, adopt or dismiss.
 */
import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';

import FeedbackAdmin, { adoptedText, contactText, hoursSince } from './index';
import { listFeedbackForReview, reviewFeedback } from '../../service/Feedback';

jest.mock('../../service/Feedback', () => {
    const actual = jest.requireActual('../../service/Feedback');
    return { ...actual, listFeedbackForReview: jest.fn(), reviewFeedback: jest.fn() };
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
};

const PAGE = { items: [ITEM], total: 1, limit: 50, offset: 0, counts: { pending: 1, adopted: 0, dismissed: 0 }, review_credits: 50 };

beforeEach(() => {
    listFeedbackForReview.mockReset();
    reviewFeedback.mockReset();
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
    fireEvent.click(screen.getByRole('tab', { name: /All feedback/ }));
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
