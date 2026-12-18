/**
 * "Set limit" on the API page saves the key's monthly spend cap on the backend
 * (`POST /api/v1/api-keys/limit`). Until 2026-12-16 it kept the figure in the page only, so no
 * cap was ever saved or enforced, and a reload showed none.
 */
import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

import ApiPage from './index';
import { getApiKeyUsage, listApiKeys, setApiKeyLimit } from '../../service/ApiKeys';

const SIGNED_IN = { user: { id: 7, email: 'tester@example.com', username: 'tester' }, isAuthenticated: true, loading: false };
let mockAuth = SIGNED_IN;
const mockOpenLoginModal = jest.fn();
jest.mock('../Auth/AuthContext', () => ({
    useAuth: () => ({ ...mockAuth, openLoginModal: mockOpenLoginModal }),
}));
jest.mock('../../utils/gtag', () => ({ trackGtagEvent: jest.fn() }));
jest.mock('../../service/ApiKeys', () => ({
    createApiKey: jest.fn(),
    deleteApiKey: jest.fn(),
    getApiKeyUsage: jest.fn(),
    listApiKeys: jest.fn(),
    setApiKeyLimit: jest.fn(),
    updateApiKeyName: jest.fn(),
    updateApiKeyStatus: jest.fn(),
}));

const KEY = {
    id: 12,
    name: 'Pipeline key',
    value: 'glkb_dev_****9f3a',
    status: 1,
    created: '2026-12-01T10:00:00Z',
    last_used: null,
    month_cost_usd: 1.25,
    limit_usd: null,
    limit_reached: false,
};

const renderPage = () => render(<MemoryRouter><ApiPage /></MemoryRouter>);

const openLimitDialog = async () => {
    fireEvent.click(await screen.findByRole('button', { name: 'Row actions' }));
    fireEvent.click(await screen.findByText('Set limit'));
    return screen.findByRole('dialog');
};

beforeEach(() => {
    jest.clearAllMocks();
    mockAuth = SIGNED_IN;
    window.matchMedia = window.matchMedia || (() => ({
        matches: false, addListener: () => {}, removeListener: () => {},
        addEventListener: () => {}, removeEventListener: () => {},
    }));
    getApiKeyUsage.mockResolvedValue({ api_list: [], balance_remaining: 0 });
});

it('saves the cap on the backend, and shows it only once saved', async () => {
    listApiKeys.mockResolvedValue([KEY]);
    setApiKeyLimit.mockResolvedValue({ ...KEY, limit_usd: 20, limit_micros: 20000000 });
    renderPage();
    const dialog = await openLimitDialog();
    fireEvent.change(within(dialog).getByLabelText('Spend cap'), { target: { value: '20' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(setApiKeyLimit).toHaveBeenCalledWith(12, 20));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    // Opened again, it shows the saved cap and this month's spending against it.
    const reopened = await openLimitDialog();
    expect(within(reopened).getByLabelText('Spend cap').value).toBe('20');
    expect(within(reopened).getByText('Spent this month: $1.25 of $20')).toBeTruthy();
});

it('reads a saved cap from the key list, and removes it on the backend', async () => {
    listApiKeys.mockResolvedValue([{ ...KEY, limit_usd: 50 }]);
    setApiKeyLimit.mockResolvedValue({ ...KEY, limit_usd: null });
    renderPage();
    const dialog = await openLimitDialog();
    expect(within(dialog).getByLabelText('Spend cap').value).toBe('50');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove Limit' }));

    await waitFor(() => expect(setApiKeyLimit).toHaveBeenCalledWith(12, null));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const reopened = await openLimitDialog();
    expect(within(reopened).getByLabelText('Spend cap').value).toBe('');
    expect(within(reopened).queryByRole('button', { name: 'Remove Limit' })).toBeNull();
});

it('keeps the dialog open and says why when the backend refuses', async () => {
    listApiKeys.mockResolvedValue([KEY]);
    setApiKeyLimit.mockRejectedValue({ response: { data: { detail: 'API key not found' } } });
    renderPage();
    const dialog = await openLimitDialog();
    fireEvent.change(within(dialog).getByLabelText('Spend cap'), { target: { value: '5' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    expect((await within(dialog).findByRole('alert')).textContent).toBe('API key not found');
    expect(screen.getByRole('dialog')).toBeTruthy();
});

// Prod report 2026-12-15: a guest who opened API got a 401, and the 401 handler reloaded the
// whole page onto /login. The page now asks nothing of the backend for a guest and offers the
// sign-in overlay instead.
it('asks a guest to sign in instead of loading keys', async () => {
    mockAuth = { user: null, isAuthenticated: false, loading: false };
    renderPage();
    await waitFor(() => expect(mockOpenLoginModal).toHaveBeenCalled());
    expect(listApiKeys).not.toHaveBeenCalled();
    expect(getApiKeyUsage).not.toHaveBeenCalled();
});

it('waits for the session before loading anything', () => {
    mockAuth = { user: null, isAuthenticated: false, loading: true };
    renderPage();
    expect(mockOpenLoginModal).not.toHaveBeenCalled();
    expect(listApiKeys).not.toHaveBeenCalled();
});

// Prod report 2026-12-15: "Usage this month" added up each key's all-time counters.
it('shows this month under "Usage this month", not the keys\' all-time totals', async () => {
    listApiKeys.mockResolvedValue([KEY]);
    getApiKeyUsage.mockResolvedValue({
        api_list: [{ id: 12, queries: 900, token: 123456, api_costs: 4321 }],
        balance_remaining: 1000,
        this_month: { queries: 3, total_tokens: 4500, cost_usd: 1.25 },
    });
    renderPage();
    const tile = async (label) => (await screen.findByText(label)).parentElement.textContent;
    await waitFor(async () => expect(await tile('Total Queries')).toBe('Total Queries3'));
    expect(await tile('Total Tokens')).toBe('Total Tokens4,500');
    expect(await tile('Total Cost')).toBe('Total Cost$1.25');
});
