/**
 * Settings → Invite friends: the link and code to copy, the rule with the server's figures, the
 * progress; hidden when invites are off or the server has no /referrals. And the invite bonus
 * left, beside the other credits.
 */
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import '@testing-library/jest-dom';

const mockState = { referral: null, reads: 0, usage: null };

jest.mock('../../config/features', () => ({ ADD_FUNDS_URL: '' }));
jest.mock('../Auth/AuthContext', () => ({
    useAuth: () => ({
        user: { email: 'reader@umich.edu', username: 'Reader', avatar_id: 0 },
        logout: () => {},
        updateUsername: () => Promise.resolve(),
        updateAvatar: () => Promise.resolve(),
        refreshUser: () => Promise.resolve(),
    }),
}));
jest.mock('../../service/Tier', () => ({
    getMyTier: () => Promise.resolve({ success: true, data: { tier: 'free' } }),
    upgradeToPro: () => Promise.resolve({ success: false }),
}));
jest.mock('../../service/credits', () => ({
    fetchUsage: () => Promise.resolve(mockState.usage),
}));
jest.mock('../../service/serviceTiers', () => ({
    DEFAULT_CREDITS_PER_USD: 10,
    fetchTierPricing: () => Promise.resolve({ creditsPerUsd: 10 }),
}));
jest.mock('../../service/referrals', () => {
    const actual = jest.requireActual('../../service/referrals');
    return {
        ...actual,
        fetchMyReferral: () => {
            mockState.reads += 1;
            return Promise.resolve(mockState.referral);
        },
    };
});
jest.mock('../../utils/gtag', () => ({ trackGtagEvent: () => {} }));

// eslint-disable-next-line import/first
import AccountPage from './index';

const REFERRAL = {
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
};

const renderPage = () => render(
    <MemoryRouter initialEntries={['/account']}>
        <AccountPage />
    </MemoryRouter>,
);

beforeAll(() => {
    window.matchMedia = window.matchMedia || (() => ({
        matches: false, addListener() {}, removeListener() {},
        addEventListener() {}, removeEventListener() {},
    }));
});

beforeEach(() => {
    mockState.referral = { ...REFERRAL };
    mockState.reads = 0;
    mockState.usage = {
        kind: 'credits', remaining: 396, monthlyAllowance: 200, monthlyRemaining: 196,
        purchasedRemaining: 0, bonusRemaining: 0, resetsAt: null, limitReached: false,
    };
});

it('shows the link, the rule with the server’s figures, and the progress', async () => {
    const writeText = jest.fn(() => Promise.resolve());
    Object.assign(navigator, { clipboard: { writeText } });
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Invite friends' }));

    expect(screen.getByText(`${window.location.origin}/?ref=K3XA9QPM`)).toBeInTheDocument();
    expect(screen.getByText(/Friends who sign up with your link get 200 credits\. You get 200 credits after each one asks their first question\. Up to 3 friends\./)).toBeInTheDocument();
    expect(screen.getByText('1 / 3')).toBeInTheDocument();
    expect(screen.getByText('1 yet to ask their first question')).toBeInTheDocument();
    expect(screen.getByText('2 left')).toBeInTheDocument();
    // Opening the tab reads the progress again.
    await waitFor(() => expect(mockState.reads).toBe(2));

    fireEvent.click(screen.getByRole('button', { name: 'Copy link' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/?ref=K3XA9QPM`));
    expect(await screen.findByRole('status')).toHaveTextContent('Invite link copied');
});

it('offers no copy once every invite is used', async () => {
    mockState.referral = { ...REFERRAL, invited: 3, remainingInvites: 0, pending: 0, rewarded: 3, creditsEarned: 600 };
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Invite friends' }));

    await screen.findByText('All invites used');
    expect(screen.queryByRole('button', { name: 'Copy link' })).not.toBeInTheDocument();
    expect(screen.getByText('600')).toBeInTheDocument();
});

it('hides the entry while invites are off, or when the server has none', async () => {
    mockState.referral = { ...REFERRAL, enabled: false };
    const { unmount } = renderPage();
    await waitFor(() => expect(mockState.reads).toBe(1));
    expect(screen.queryByRole('button', { name: 'Invite friends' })).not.toBeInTheDocument();
    expect(screen.queryByText('Invite Friends')).not.toBeInTheDocument();
    unmount();

    mockState.referral = null; // fetchMyReferral's answer when /referrals/me fails
    renderPage();
    await waitFor(() => expect(mockState.reads).toBe(2));
    expect(screen.queryByRole('button', { name: 'Invite friends' })).not.toBeInTheDocument();
});

it('shows the invite bonus left beside the monthly credits, once there is some', async () => {
    mockState.usage = { ...mockState.usage, bonusRemaining: 200 };
    renderPage();

    expect(await screen.findByText('Bonus Credits')).toBeInTheDocument();
    expect(screen.getByText('200 available')).toBeInTheDocument();
    expect(screen.getByText('Never expire')).toBeInTheDocument();
});
