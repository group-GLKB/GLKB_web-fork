/**
 * Suggestions about GLKB in general (glkb-backend app/api/v1/suggestions.py). Feedback on one answer
 * is service/Feedback.js.
 *
 *   POST /api/v1/suggestions   {suggestion, page?, contact_method?} -> 201 {ok, message, created_at}
 *
 * The team reads them on /admin/feedback with the feedback on answers; adopting one adds free
 * credits. `contact_method: account_email` because the dialog says we may email the reader.
 */
import axios from '../utils/axiosConfig';

export const SUGGESTION_MAX_LENGTH = 5000;

export const submitSuggestion = async ({ suggestion, page }) => {
    const payload = { suggestion: String(suggestion ?? '').trim(), contact_method: 'account_email' };
    if (page) payload.page = page;
    const { data } = await axios.post('/api/v1/suggestions', payload);
    return data;
};
