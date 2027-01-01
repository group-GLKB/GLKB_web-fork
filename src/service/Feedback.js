/**
 * Feedback on an answer, and what it earns (glkb-backend app/api/v1/feedback.py, 2026-12-09;
 * words and calls 2026-12-10).
 *
 *   POST /api/v1/feedback                        rate one answer; a written comment earns credits;
 *                                                `interview` offers a call with the team
 *   GET  /api/v1/feedback/reward                 the terms, rewards left, what was already sent
 *   GET  /api/v1/admin/feedback                  operators: the comments to review, the calls
 *   POST /api/v1/admin/feedback/{id}/review      operators: adopt or dismiss
 *   POST /api/v1/admin/feedback/{id}/interview   operators: the call happened (credits) or won't
 *   POST /api/v1/admin/feedback/{id}/reply       operators: write to the reader
 *   POST /api/v1/admin/suggestions/{id}/review   the same review, for a suggestion
 *   POST /api/v1/admin/suggestions/{id}/reply    the same reply, for a suggestion
 */
import axios from '../utils/axiosConfig';

const FEEDBACK_BASE_URL = '/api/v1/feedback';
const ADMIN_BASE_URL = '/api/v1/admin/feedback';
const ADMIN_SUGGESTIONS_URL = '/api/v1/admin/suggestions';

export const CONTACT_ACCOUNT_EMAIL = 'account_email';
export const CONTACT_OTHER_EMAIL = 'other_email';
export const CONTACT_PHONE = 'phone';
export const CONTACT_NONE = 'none';

/* Chinese and Japanese are written without spaces, so each of their characters is a word;
   Korean has spaces and counts like English. */
const CJK = '\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff';
const WORD_RE = new RegExp(`[${CJK}]|[^\\s${CJK}]+`, 'g');
const HAS_LETTER_RE = /[\p{L}\p{N}]/u;

/** Words that count toward the reward, as the backend counts them (`comment_words`): runs of
 *  non-space characters with a letter or digit in them, and every CJK character. */
export const countWords = (text) => (String(text ?? '').match(WORD_RE) || [])
    .filter((token) => HAS_LETTER_RE.test(token)).length;

/** Whether a comment on this answer can still earn the instant reward: rewards on, a
 *  conversation that was charged (not a free example answer), rewards left this month, and
 *  nothing earned on this answer yet. */
export const canEarnReward = (terms) => Boolean(
    terms?.enabled
    && terms.instantCredits > 0
    && terms.eligible !== false
    && terms.rewardsLeft > 0
    && !((terms.existing?.creditsGranted || 0) > 0),
);

export const isValidEmail = (value) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(value ?? '').trim());

export const isValidPhone = (value) => {
    const text = String(value ?? '').trim();
    if (!/^\+?[\d\s().-]+$/.test(text)) return false;
    const digits = text.replace(/\D/g, '').length;
    return digits >= 7 && digits <= 15;
};

export const submitChatFeedback = async ({
    sessionId,
    messageId,
    rating,
    feedback = '',
    contactMethod,
    contactValue,
    interview = false,
}) => {
    const payload = {
        history_id: Number(sessionId),
        rating,
        feedback,
    };
    if (messageId) payload.message_id = Number(messageId);
    if (contactMethod) payload.contact_method = contactMethod;
    if (contactValue && (contactMethod === CONTACT_OTHER_EMAIL || contactMethod === CONTACT_PHONE)) {
        payload.contact_value = contactValue.trim();
    }
    if (interview) payload.interview = true;
    const response = await axios.post(FEEDBACK_BASE_URL, payload);
    return response.data;
};

/**
 * The reward terms for the dialog and the floating prompt, or null when they cannot be read —
 * a backend from before rewards (404), or any error. Null means: ask for stars and a comment as
 * before, promise nothing. A backend from before words and calls (no `min_comment_words`) is
 * treated the same way, so the reader is never promised a rule the server does not apply.
 */
export const fetchFeedbackReward = async ({ historyId, messageId } = {}) => {
    const params = {};
    if (historyId) params.history_id = Number(historyId);
    if (historyId && messageId) params.message_id = Number(messageId);
    try {
        const { data } = await axios.get(`${FEEDBACK_BASE_URL}/reward`, { params });
        if (!data || typeof data !== 'object' || !('min_comment_words' in data)) return null;
        return {
            enabled: Boolean(data.enabled),
            instantCredits: Number(data.instant_credits) || 0,
            minCommentWords: Number(data.min_comment_words) || 0,
            monthlyLimit: Number(data.monthly_limit) || 0,
            rewardsLeft: Number(data.rewards_left) || 0,
            reviewCredits: Number(data.review_credits) || 0,
            interviewCredits: Number(data.interview_credits) || 0,
            reviewHours: Number(data.review_hours) || 0,
            // null: not asked about a conversation; false: a free one (no instant reward)
            eligible: typeof data.eligible === 'boolean' ? data.eligible : null,
            accountEmail: data.account_email || '',
            existing: data.existing
                ? {
                    rating: Number(data.existing.rating) || 0,
                    feedback: data.existing.feedback || '',
                    contactMethod: data.existing.contact_method || CONTACT_NONE,
                    contactValue: data.existing.contact_value || '',
                    creditsGranted: Number(data.existing.credits_granted) || 0,
                    reviewStatus: data.existing.review_status || null,
                    interviewStatus: data.existing.interview_status || null,
                }
                : null,
        };
    } catch (error) {
        return null;
    }
};

export const listFeedbackForReview = async ({ status = 'pending', limit = 50, offset = 0 } = {}) => {
    // kind=all: suggestions too. A backend from before the merge ignores it and lists feedback.
    const { data } = await axios.get(ADMIN_BASE_URL, { params: { status, limit, offset, kind: 'all' } });
    return data;
};

/** `kind` says which list `id` is from: feedback 3 and suggestion 3 are different readers'. */
export const reviewFeedback = async (id, { kind, decision, note, message }) => {
    const body = { decision };
    if (note) body.note = note;
    if (message) body.message = message;
    const base = kind === 'suggestion' ? ADMIN_SUGGESTIONS_URL : ADMIN_BASE_URL;
    const { data } = await axios.post(`${base}/${id}/review`, body);
    return data;
};

/** Email the reader, or (`by: 'text'`, a phone contact) record what the operator texted. */
export const replyToFeedback = async (id, { kind, by, message }) => {
    const base = kind === 'suggestion' ? ADMIN_SUGGESTIONS_URL : ADMIN_BASE_URL;
    const { data } = await axios.post(`${base}/${id}/reply`, { by, message });
    return data;
};

export const markInterview = async (id, { decision, note }) => {
    const body = { decision };
    if (note) body.note = note;
    const { data } = await axios.post(`${ADMIN_BASE_URL}/${id}/interview`, body);
    return data;
};

/** The error a request failed with, as one sentence for the reader. */
export const feedbackErrorText = (error, fallback = 'Failed to submit feedback. Please try again.') => {
    const detail = error?.response?.data?.detail;
    if (typeof detail === 'string' && detail.trim()) return detail.trim();
    if (Array.isArray(detail) && detail.length) {
        // Pydantic: "Value error, Enter a valid email address."
        const msg = String(detail[0]?.msg || '').replace(/^Value error,\s*/i, '');
        if (msg) return msg;
    }
    return fallback;
};
