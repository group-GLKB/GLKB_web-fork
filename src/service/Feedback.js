/**
 * Feedback on an answer, and what it earns (glkb-backend app/api/v1/feedback.py, 2026-12-09).
 *
 *   POST /api/v1/feedback                      rate one answer; a written comment earns credits
 *   GET  /api/v1/feedback/reward               the terms, rewards left, what was already sent
 *   GET  /api/v1/admin/feedback                operators: the comments to review
 *   POST /api/v1/admin/feedback/{id}/review    operators: adopt or dismiss
 */
import axios from '../utils/axiosConfig';

const FEEDBACK_BASE_URL = '/api/v1/feedback';
const ADMIN_BASE_URL = '/api/v1/admin/feedback';

export const CONTACT_ACCOUNT_EMAIL = 'account_email';
export const CONTACT_OTHER_EMAIL = 'other_email';
export const CONTACT_PHONE = 'phone';
export const CONTACT_NONE = 'none';

/** Characters that count toward the reward: whitespace runs count once (as the backend counts). */
export const commentLength = (text) => String(text ?? '').trim().replace(/\s+/g, ' ').length;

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
    const response = await axios.post(FEEDBACK_BASE_URL, payload);
    return response.data;
};

/**
 * The reward terms for the dialog, or null when they cannot be read — a backend from before
 * rewards (404), or any error. Null means: ask for stars and a comment as before, promise nothing.
 */
export const fetchFeedbackReward = async ({ historyId, messageId } = {}) => {
    const params = {};
    if (historyId && messageId) {
        params.history_id = Number(historyId);
        params.message_id = Number(messageId);
    }
    try {
        const { data } = await axios.get(`${FEEDBACK_BASE_URL}/reward`, { params });
        if (!data || typeof data !== 'object') return null;
        return {
            enabled: Boolean(data.enabled),
            instantCredits: Number(data.instant_credits) || 0,
            minCommentChars: Number(data.min_comment_chars) || 0,
            monthlyLimit: Number(data.monthly_limit) || 0,
            rewardsLeft: Number(data.rewards_left) || 0,
            reviewCredits: Number(data.review_credits) || 0,
            reviewHours: Number(data.review_hours) || 0,
            accountEmail: data.account_email || '',
            existing: data.existing
                ? {
                    rating: Number(data.existing.rating) || 0,
                    feedback: data.existing.feedback || '',
                    contactMethod: data.existing.contact_method || CONTACT_NONE,
                    contactValue: data.existing.contact_value || '',
                    creditsGranted: Number(data.existing.credits_granted) || 0,
                    reviewStatus: data.existing.review_status || null,
                }
                : null,
        };
    } catch (error) {
        return null;
    }
};

export const listFeedbackForReview = async ({ status = 'pending', limit = 50, offset = 0 } = {}) => {
    const { data } = await axios.get(ADMIN_BASE_URL, { params: { status, limit, offset } });
    return data;
};

export const reviewFeedback = async (id, { decision, note, message }) => {
    const body = { decision };
    if (note) body.note = note;
    if (message) body.message = message;
    const { data } = await axios.post(`${ADMIN_BASE_URL}/${id}/review`, body);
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
