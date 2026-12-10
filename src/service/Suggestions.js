/**
 * Suggestions about a conversation (glkb-backend app/api/v1/suggestions.py, 2026-12-10).
 *
 *   POST /api/v1/suggestions   {history_id?, suggestion} -> 201 {ok, message, created_at}
 *
 * The backend appends each one to a CSV with the reader's account and the conversation; the
 * team reads them and adds free credits for useful ones by hand.
 */
import axios from '../utils/axiosConfig';

export const SUGGESTION_MAX_LENGTH = 5000;

export const submitSuggestion = async ({ historyId, suggestion }) => {
    const payload = { suggestion: String(suggestion ?? '').trim() };
    const id = Number(historyId);
    if (Number.isInteger(id) && id > 0) payload.history_id = id;
    const { data } = await axios.post('/api/v1/suggestions', payload);
    return data;
};
