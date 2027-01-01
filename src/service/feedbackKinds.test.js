/**
 * Which path a review goes to, and what the two dialogs send. The ids of feedback and
 * suggestions overlap, so the wrong path would pay the wrong reader.
 */
import axios from '../utils/axiosConfig';
import { listFeedbackForReview, replyToFeedback, reviewFeedback } from './Feedback';
import { submitSuggestion } from './Suggestions';

jest.mock('../utils/axiosConfig', () => ({ __esModule: true, default: { get: jest.fn(), post: jest.fn() } }));

beforeEach(() => {
    axios.get.mockResolvedValue({ data: {} });
    axios.post.mockResolvedValue({ data: {} });
});

test('a review goes to the list the row is from', async () => {
    await reviewFeedback(3, { kind: 'suggestion', decision: 'adopt' });
    await reviewFeedback(3, { kind: 'feedback', decision: 'adopt' });
    await reviewFeedback(3, { decision: 'dismiss' });
    expect(axios.post.mock.calls.map(([url]) => url)).toEqual([
        '/api/v1/admin/suggestions/3/review', '/api/v1/admin/feedback/3/review', '/api/v1/admin/feedback/3/review',
    ]);
});

test('so does a reply', async () => {
    await replyToFeedback(3, { kind: 'suggestion', by: 'email', message: 'Hi' });
    await replyToFeedback(3, { kind: 'feedback', by: 'text', message: 'Hi' });
    expect(axios.post.mock.calls.slice(-2)).toEqual([
        ['/api/v1/admin/suggestions/3/reply', { by: 'email', message: 'Hi' }], ['/api/v1/admin/feedback/3/reply', { by: 'text', message: 'Hi' }],
    ]);
});

test('the queue asks for both kinds; a suggestion says where it is from and that we may email', async () => {
    await listFeedbackForReview({ status: 'pending' });
    expect(axios.get.mock.calls[0][1].params).toEqual({ status: 'pending', limit: 50, offset: 0, kind: 'all' });
    await submitSuggestion({ page: '/library', suggestion: ' x ' });
    expect(axios.post).toHaveBeenLastCalledWith('/api/v1/suggestions', { suggestion: 'x', page: '/library', contact_method: 'account_email' });
});
