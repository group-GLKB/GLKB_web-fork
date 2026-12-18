import axios from 'axios';

import {
    checkReferralCode,
    clearReferralCode,
    fetchMyReferral,
    getStoredReferralCode,
    inviteLink,
    parseReferralResult,
    REFERRAL_STORAGE_KEY,
    referralCodeField,
    referralCodeFromSearch,
    WITH_COOKIES,
    searchWithoutReferral,
    storeReferralCode,
} from './referrals';

jest.mock('axios');

beforeEach(() => {
    localStorage.clear();
});

describe('the code this browser holds', () => {
    it('reads ?ref= trimmed and upper-cased, and drops it from the address', () => {
        expect(referralCodeFromSearch('?ref=%20k3xa9qpm%20&q=1')).toBe('K3XA9QPM');
        expect(referralCodeFromSearch('?q=1')).toBe('');
        expect(searchWithoutReferral('?ref=K3XA9QPM&q=1')).toBe('?q=1');
        expect(searchWithoutReferral('?ref=K3XA9QPM')).toBe('');
    });

    it('sends referral_code only when one is stored', () => {
        expect(referralCodeField()).toEqual({});
        storeReferralCode('k3xa9qpm');
        expect(localStorage.getItem(REFERRAL_STORAGE_KEY)).toBe('K3XA9QPM');
        expect(referralCodeField()).toEqual({ referral_code: 'K3XA9QPM' });
        clearReferralCode();
        expect(getStoredReferralCode()).toBe('');
    });

    it('builds the link on the site root', () => {
        expect(inviteLink('K3XA9QPM', 'https://glkb.org')).toBe('https://glkb.org/?ref=K3XA9QPM');
        expect(inviteLink('', 'https://glkb.org')).toBe('');
    });
});

describe('the API', () => {
    it('checks a code with cookies, so the guest cookie is planted', async () => {
        axios.get.mockResolvedValue({ data: { valid: true, invitee_credits: 200 } });
        await expect(checkReferralCode('k3xa9qpm')).resolves.toEqual({ valid: true, inviteeCredits: 200 });
        expect(axios.get).toHaveBeenCalledWith('/api/v1/referrals/codes/K3XA9QPM', WITH_COOKIES);
        expect(WITH_COOKIES).toEqual({ withCredentials: true });
    });

    it('answers null when the check cannot be made', async () => {
        axios.get.mockRejectedValue(new Error('offline'));
        await expect(checkReferralCode('K3XA9QPM')).resolves.toBeNull();
    });

    it('reads the account’s code and progress', async () => {
        axios.get.mockResolvedValue({
            data: {
                enabled: true, code: 'K3XA9QPM', inviter_credits: 200, invitee_credits: 200, max_invites: 3,
                invited: 1, remaining_invites: 2, pending: 1, rewarded: 0, credits_earned: 0,
            },
        });
        await expect(fetchMyReferral()).resolves.toEqual({
            enabled: true,
            code: 'K3XA9QPM',
            inviterCredits: 200,
            inviteeCredits: 200,
            maxInvites: 3,
            invited: 1,
            remainingInvites: 2,
            pending: 1,
            rewarded: 0,
            creditsEarned: 0,
        });
        expect(axios.get).toHaveBeenCalledWith('/api/v1/referrals/me', WITH_COOKIES);
    });

    it('reads a sign-in’s referral outcome', () => {
        expect(parseReferralResult(null)).toBeNull();
        expect(parseReferralResult({ applied: true, credits: 200, reason: null }))
            .toEqual({ applied: true, credits: 200, reason: null, pending: false });
        expect(parseReferralResult({ applied: true, credits: 200, reason: null, pending: true }))
            .toEqual({ applied: true, credits: 200, reason: null, pending: true });
        expect(parseReferralResult({ applied: false, credits: 0, reason: 'not_eligible' }))
            .toEqual({ applied: false, credits: 0, reason: 'not_eligible', pending: false });
    });
});
