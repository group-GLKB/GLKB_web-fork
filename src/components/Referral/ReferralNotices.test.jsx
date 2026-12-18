/**
 * An invite link on arrival: the code is kept for sign-in and dropped from the address, the check
 * plants the guest cookie, a good code offers the bonus, a bad one is forgotten. Signed in, the
 * link is ignored. After a sign-in that paid out, a welcome.
 */
import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import '@testing-library/jest-dom';

const mockAuth = {
    isAuthenticated: false,
    loading: false,
    isLoginModalOpen: false,
    referralWelcome: null,
    opened: 0,
    dismissed: 0,
};
const mockCheck = { result: null, calls: [] };
const mockUsageReads = [];

jest.mock('../Auth/AuthContext', () => ({
    useAuth: () => ({
        ...mockAuth,
        openLoginModal: () => { mockAuth.opened += 1; },
        dismissReferralWelcome: mockDismiss,
    }),
}));
// Stable across renders, as AuthContext's is.
function mockDismiss() { mockAuth.dismissed += 1; }
jest.mock('../../service/referrals', () => {
    const actual = jest.requireActual('../../service/referrals');
    return {
        ...actual,
        checkReferralCode: (code) => {
            mockCheck.calls.push(code);
            return Promise.resolve(mockCheck.result);
        },
    };
});
jest.mock('../../service/credits', () => ({
    fetchUsage: (args) => { mockUsageReads.push(args); return Promise.resolve(null); },
}));
jest.mock('../../utils/gtag', () => ({ trackGtagEvent: () => {} }));

// eslint-disable-next-line import/first
import ReferralNotices from './ReferralNotices';

let currentLocation;
const LocationProbe = () => {
    currentLocation = useLocation();
    return null;
};

const renderAt = (path) => render(
    <MemoryRouter initialEntries={[path]}>
        <ReferralNotices />
        <LocationProbe />
    </MemoryRouter>,
);

beforeEach(() => {
    localStorage.clear();
    Object.assign(mockAuth, {
        isAuthenticated: false, loading: false, isLoginModalOpen: false, referralWelcome: null, opened: 0, dismissed: 0,
    });
    mockCheck.result = { valid: true, inviteeCredits: 200 };
    mockCheck.calls = [];
    mockUsageReads.length = 0;
});

it('keeps a good code, drops it from the address, and offers the bonus', async () => {
    renderAt('/?ref=k3xa9qpm&utm=x');

    expect(await screen.findByText(/A friend invited you to GLKB/)).toHaveTextContent('200 bonus credits');
    expect(mockCheck.calls).toEqual(['K3XA9QPM']);
    expect(localStorage.getItem('glkb_referral_code')).toBe('K3XA9QPM');
    expect(currentLocation.search).toBe('?utm=x');

    fireEvent.click(screen.getByRole('button', { name: 'Sign up' }));
    expect(mockAuth.opened).toBe(1);
});

it('forgets a code the check turns down, and offers nothing', async () => {
    mockCheck.result = { valid: false, inviteeCredits: 200 };
    renderAt('/?ref=NOPE1234');

    await waitFor(() => expect(localStorage.getItem('glkb_referral_code')).toBeNull());
    expect(screen.queryByText(/A friend invited you/)).not.toBeInTheDocument();
});

it('keeps the code when the check cannot be made, without an offer', async () => {
    mockCheck.result = null;
    renderAt('/?ref=K3XA9QPM');

    await waitFor(() => expect(mockCheck.calls).toHaveLength(1));
    expect(localStorage.getItem('glkb_referral_code')).toBe('K3XA9QPM');
    expect(screen.queryByText(/A friend invited you/)).not.toBeInTheDocument();
});

it('ignores the link when signed in: nothing kept, nothing checked, address untouched', async () => {
    mockAuth.isAuthenticated = true;
    renderAt('/chat?ref=K3XA9QPM');

    await act(async () => {});
    expect(mockCheck.calls).toEqual([]);
    expect(localStorage.getItem('glkb_referral_code')).toBeNull();
    expect(currentLocation.search).toBe('?ref=K3XA9QPM');
});

// Since 2026-12-17 the bonus is paid at the first answered question (prod report 2026-12-15:
// codes were farmed with new accounts); the sign-in says it is coming.
it('welcomes a sign-in whose bonus is promised, saying when it comes', async () => {
    mockAuth.isAuthenticated = true;
    mockAuth.referralWelcome = { credits: 200, pending: true };
    renderAt('/chat');

    expect(screen.getByRole('status')).toHaveTextContent(
        "Welcome to GLKB! You'll get 200 bonus credits once your first question is answered.",
    );
});

it('welcomes a sign-in that paid out and refreshes the balance', async () => {
    mockAuth.isAuthenticated = true;
    mockAuth.referralWelcome = { credits: 200 };
    renderAt('/chat');

    expect(screen.getByRole('status')).toHaveTextContent('Welcome to GLKB! You got 200 bonus credits.');
    expect(mockUsageReads).toEqual([{ isAuthenticated: true }]);
});
