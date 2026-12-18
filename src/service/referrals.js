/**
 * Invite a friend (glkb-backend `/api/v1/referrals`, `/api/v1/email-auth`).
 *
 *   every account has one fixed code; its link is `<site>/?ref=<code>`
 *   a friend who signs up a NEW account with it gets `invitee_credits`, and the inviter
 *   `inviter_credits`, both when the friend's first question is answered and charged (since
 *   2026-12-17: before, the friend's came at sign-up, which made a code worth farming with new
 *   accounts); an address that reaches another account's mailbox (a +tag, gmail's dots) is not a
 *   new friend. At most `max_invites` friends per code are rewarded. Every amount comes from the server — nothing here is hard-coded.
 *
 * The backend tells a new device from a known one by an HttpOnly `glkb_guest` cookie, planted by
 * the code check on the landing page and read again at sign-in. So these calls carry cookies
 * (`withCredentials`). Skip the check and every invite is judged `not_eligible`.
 *
 * The API host is another site than the page (glkb.org → *.dcmb.med.umich.edu; glkb.org does NOT
 * proxy /reorg-api — it answers with index.html), so to the browser that cookie is a third-party
 * cookie: the backend must set it `SameSite=None; Secure` and answer CORS with credentials for
 * the page's origin, and browsers that block third-party cookies (Safari) will still drop it.
 */
// Plain axios, as in service/Auth.jsx, which imports this: the About page is prerendered in Node
// (scripts/prerender.cjs) and utils/axiosConfig reads `window` on load. It is the same instance;
// src/index.js installs that config's base URL and JWT interceptor at startup.
import axios from 'axios';

export const REFERRAL_STORAGE_KEY = 'glkb_referral_code';
export const REFERRAL_PARAM = 'ref';

/** Request config for the calls that read or plant the guest cookie: the usual API host, with cookies. */
export const WITH_COOKIES = Object.freeze({ withCredentials: true });

const num = (value) => {
    if (value === null || value === undefined || value === '') return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
};

// ---------------------------------------------------------------- the code this browser holds

/** Codes are case-insensitive; the backend upper-cases them. Blank → ''. */
export const normalizeReferralCode = (code) => (typeof code === 'string' ? code.trim().toUpperCase() : '');

export const getStoredReferralCode = () => {
    try {
        return normalizeReferralCode(window.localStorage.getItem(REFERRAL_STORAGE_KEY) || '');
    } catch (error) {
        return '';
    }
};

export const storeReferralCode = (code) => {
    try {
        window.localStorage.setItem(REFERRAL_STORAGE_KEY, normalizeReferralCode(code));
    } catch (error) {
        /* storage blocked: the invite is lost, sign-in still works */
    }
};

export const clearReferralCode = () => {
    try {
        window.localStorage.removeItem(REFERRAL_STORAGE_KEY);
    } catch (error) {
        /* nothing to clear */
    }
};

/** `{ referral_code }` for a sign-in body when this browser holds one, else `{}` (no field). */
export const referralCodeField = () => {
    const code = getStoredReferralCode();
    return code ? { referral_code: code } : {};
};

/** The `?ref=` code in a location's search string, or ''. */
export const referralCodeFromSearch = (search = '') => {
    try {
        return normalizeReferralCode(new URLSearchParams(search).get(REFERRAL_PARAM) || '');
    } catch (error) {
        return '';
    }
};

/** The search string without `ref` ('' when nothing is left), for replacing the address. */
export const searchWithoutReferral = (search = '') => {
    const params = new URLSearchParams(search);
    params.delete(REFERRAL_PARAM);
    const rest = params.toString();
    return rest ? `?${rest}` : '';
};

// ---------------------------------------------------------------- the API

/**
 * Checks a code and plants the guest cookie. Public. Resolves to `{ valid, inviteeCredits }`, or
 * null when the server could not be reached (the code is then kept for sign-in).
 */
export const checkReferralCode = (code) => axios.get(
    `/api/v1/referrals/codes/${encodeURIComponent(normalizeReferralCode(code))}`,
    WITH_COOKIES,
)
    .then((response) => ({
        valid: Boolean(response?.data?.valid),
        inviteeCredits: num(response?.data?.invitee_credits),
    }))
    .catch(() => null);

export const parseMyReferral = (data) => ({
    enabled: data?.enabled !== false,
    code: normalizeReferralCode(data?.code || ''),
    inviterCredits: num(data?.inviter_credits),
    inviteeCredits: num(data?.invitee_credits),
    maxInvites: num(data?.max_invites),
    invited: num(data?.invited) ?? 0,
    remainingInvites: num(data?.remaining_invites),
    pending: num(data?.pending) ?? 0,
    rewarded: num(data?.rewarded) ?? 0,
    creditsEarned: num(data?.credits_earned) ?? 0,
});

/**
 * The signed-in account's code and progress, or null when it cannot be read. The first call makes
 * the code. It also records this browser as the account's device, so an inviter who signs out
 * and signs a second account up here gets nothing — hence with cookies, like the rest.
 */
export const fetchMyReferral = () => axios.get('/api/v1/referrals/me', WITH_COOKIES)
    .then((response) => parseMyReferral(response?.data))
    .catch(() => null);

/** The link a friend opens: this site's root with the code. */
export const inviteLink = (code, origin = window.location.origin) => (
    code ? `${origin}/?${REFERRAL_PARAM}=${encodeURIComponent(code)}` : ''
);

/**
 * A sign-in response's `referral` (`{ applied, credits, reason }`), or null when no code was sent.
 * `reason` (only when not applied): not_new_account · invalid_code · limit_reached · not_eligible ·
 * own_code · disabled. All are silent in the UI — `not_eligible` especially, which is the
 * anti-abuse rule and must not explain itself.
 */
export const parseReferralResult = (referral) => {
    if (!referral || typeof referral !== 'object') return null;
    return {
        applied: referral.applied === true,
        credits: num(referral.credits),
        reason: referral.reason || null,
        // The bonus is promised, paid at the first answered question (a backend from before
        // 2026-12-17 sends no `pending`: it paid at sign-up).
        pending: referral.pending === true,
    };
};
