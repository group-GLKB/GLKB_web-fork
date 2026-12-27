/**
 * Suggestions from any page: one dialog, opened by an event from the sidebar, Settings and the site
 * footer. Signed out it asks for a sign-in; signed in it sends the page, never which conversation.
 */
import React from 'react';
import { readFileSync } from 'fs';
import { join } from 'path';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { MemoryRouter } from 'react-router-dom';

import { submitSuggestion } from '../../service/Suggestions';
import { openSuggestions, suggestionPage } from '../../utils/suggestions';
import { useAuth } from '../Auth/AuthContext';
import { PhoneTopBar } from '../LiteratureReview/Chrome';
import { SiteFooter } from '../SiteChrome';
import Suggestions, { SUGGESTION_SIGN_IN_REASON } from './index';
import { SUGGESTION_SAVED_TEXT } from './SuggestionDialog';

jest.mock('../Auth/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../service/Suggestions', () => ({
    ...jest.requireActual('../../service/Suggestions'), submitSuggestion: jest.fn(),
}));

const openLoginModal = jest.fn();
const page = (path, isAuthenticated, children = null) => {
    useAuth.mockReturnValue({ isAuthenticated, openLoginModal });
    render(<MemoryRouter initialEntries={[path]}>{children}<Suggestions /></MemoryRouter>);
};

beforeEach(() => { openLoginModal.mockReset(); submitSuggestion.mockReset(); });

test('nothing shows until it is opened', () => {
    page('/library', true);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

test('signed in: opens, sends the page, says it was saved', async () => {
    submitSuggestion.mockResolvedValue({ ok: true });
    page('/chat/8c1f0c1e-0000-4000-8000-000000000000', true);
    act(() => openSuggestions());
    fireEvent.change(screen.getByRole('textbox', { name: 'Your suggestion' }), { target: { value: 'Dark mode' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit suggestion' }));
    expect(await screen.findByText(SUGGESTION_SAVED_TEXT)).toBeInTheDocument();
    expect(submitSuggestion).toHaveBeenCalledWith({ page: '/chat', suggestion: 'Dark mode' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
});

test('signed out: asks for a sign-in instead', () => {
    page('/', false);
    act(() => openSuggestions());
    expect(openLoginModal).toHaveBeenCalledWith(SUGGESTION_SIGN_IN_REASON);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

test('the site footer opens it', () => {
    page('/contact', true, <SiteFooter />);
    fireEvent.click(screen.getByRole('button', { name: 'Suggestions' }));
    expect(screen.getByRole('dialog', { name: 'Share a suggestion' })).toBeInTheDocument();
});

test('a review on a phone, which has no sidebar, opens it from its own bar', () => {
    page('/literature-review', true, <PhoneTopBar step={0} />);
    fireEvent.click(screen.getByRole('button', { name: 'Suggestions' }));
    expect(screen.getByRole('dialog', { name: 'Share a suggestion' })).toBeInTheDocument();
});

test('a page never names the conversation, the review or a query', () => {
    expect(suggestionPage('/chat/abc')).toBe('/chat');
    expect(suggestionPage('/literature-review/abc')).toBe('/literature-review');
    expect(suggestionPage('/blog/some-post')).toBe('/blog/some-post');
    expect(suggestionPage('/')).toBe('/');
    expect(suggestionPage('')).toBe('/');
    expect(suggestionPage(`/${'x'.repeat(300)}`)).toBeUndefined();
});

/* The sidebar, the chat and Settings are thousands of lines behind a router and several contexts, so
   where the entry is drawn is asserted in the source, as the other wiring tests do. */
describe('where it is offered', () => {
    const read = (path) => readFileSync(join(__dirname, '..', path), 'utf-8');

    test('in the sidebar\'s pinned area, on every page, signed in or not', () => {
        const nav = read('Units/NavBarWhite/index.jsx');
        const at = nav.indexOf('{SUGGESTIONS_ENABLED && renderNavItem(suggestionsItem)}');
        expect(at).toBeGreaterThan(nav.indexOf("<Box sx={{ mt: 'auto'"));
        expect(at).toBeLessThan(nav.indexOf('renderNavItem(citeItem)'));
    });

    test('in Settings, which has a rail of its own, and once in the layout', () => {
        expect(read('AccountPage/index.jsx')).toContain('className="settings-nav-item" onClick={openSuggestions}');
        expect(read('Layout/index.jsx').match(/<Suggestions \/>/g)).toHaveLength(1);
    });

    test('not in the chat header: there, Feedback is about one answer and needs its id', () => {
        const chat = read('LLMAgent/index.jsx');
        expect(chat).not.toMatch(/SuggestionDialog|openSuggestions/);
        expect(chat).toContain('setFeedbackTarget({ historyId, messageId });');
        expect(chat).toContain('if (messageId == null) {');
    });
});
