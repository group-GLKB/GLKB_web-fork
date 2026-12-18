/**
 * The sign-in overlay's optional invite code: a typed code is checked (which plants the guest
 * cookie) and stored only when good; a code from an invite link shows as applied; the email
 * sign-in waits for the check.
 */
import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import '@testing-library/jest-dom';

const mockState = { checks: [], results: {}, logins: [] };

jest.mock('../AuthContext', () => ({
    useAuth: () => ({
        login: (email) => {
            mockState.logins.push({ email, storedCode: globalThis.localStorage.getItem('glkb_referral_code') });
            return Promise.resolve({ success: true });
        },
        loginWithGoogle: () => Promise.resolve({ success: true }),
        isLoginModalOpen: true,
        loginReason: '',
        closeLoginModal: () => {},
    }),
}));
jest.mock('../../../service/referrals', () => {
    const actual = jest.requireActual('../../../service/referrals');
    return {
        ...actual,
        checkReferralCode: (code) => {
            mockState.checks.push(code);
            return Promise.resolve(code in mockState.results ? mockState.results[code] : { valid: true, inviteeCredits: 200 });
        },
    };
});

// eslint-disable-next-line import/first
import LoginModal from './index';

const renderModal = () => render(
    <MemoryRouter>
        <LoginModal />
    </MemoryRouter>,
);

beforeEach(() => {
    localStorage.clear();
    mockState.checks = [];
    mockState.results = {};
    mockState.logins = [];
});

const openField = () => {
    fireEvent.click(screen.getByRole('button', { name: 'Have an invite code?' }));
    return screen.getByLabelText(/Invite code/);
};

it('checks a typed code when the field is left, and stores it when good', async () => {
    renderModal();
    const field = openField();

    fireEvent.change(field, { target: { value: ' k3xa9qpm ' } });
    expect(field).toHaveValue('K3XA9QPM');
    fireEvent.blur(field);

    expect(await screen.findByText("You'll get 200 bonus credits with your first question.")).toBeInTheDocument();
    expect(mockState.checks).toEqual(['K3XA9QPM']);
    expect(localStorage.getItem('glkb_referral_code')).toBe('K3XA9QPM');
});

it('does not store a code the check turns down', async () => {
    mockState.results.NOPE1234 = { valid: false, inviteeCredits: 200 };
    renderModal();
    const field = openField();

    fireEvent.change(field, { target: { value: 'NOPE1234' } });
    fireEvent.blur(field);

    expect(await screen.findByText(/isn't valid/)).toBeInTheDocument();
    expect(localStorage.getItem('glkb_referral_code')).toBeNull();
});

it('shows a code held from an invite link as applied, without checking it again', async () => {
    localStorage.setItem('glkb_referral_code', 'K3XA9QPM');
    renderModal();

    expect(screen.getByLabelText(/Invite code/)).toHaveValue('K3XA9QPM');
    expect(screen.getByText('Invite code applied.')).toBeInTheDocument();
    await act(async () => {});
    expect(mockState.checks).toEqual([]);
});

it('drops the held code when the field is edited, until the new one checks out', async () => {
    localStorage.setItem('glkb_referral_code', 'K3XA9QPM');
    renderModal();
    const field = screen.getByLabelText(/Invite code/);

    fireEvent.change(field, { target: { value: '' } });
    expect(localStorage.getItem('glkb_referral_code')).toBeNull();
    fireEvent.blur(field);
    await act(async () => {});
    expect(mockState.checks).toEqual([]);
});

it('has the email sign-in wait for the check, so the code is stored by then', async () => {
    renderModal();
    const field = openField();
    fireEvent.change(field, { target: { value: 'K3XA9QPM' } });

    fireEvent.change(screen.getByPlaceholderText('sarah@university.edu'), { target: { value: 'friend@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    await waitFor(() => expect(mockState.logins).toHaveLength(1));
    expect(mockState.checks).toEqual(['K3XA9QPM']);
    expect(mockState.logins[0]).toEqual({ email: 'friend@example.com', storedCode: 'K3XA9QPM' });
});
