/**
 * The docs' front page lives at /api-docs (2026-12-16). /api-docs/overview is an alias of it, which
 * is never indexed (config/publicSeo.js) and which Amplify answers with a 301. Before, the app
 * moved every reader from /api-docs to the alias, so a search engine that runs the page found
 * "noindex" on the front page of the docs. Now the app keeps /api-docs, sends the alias back to
 * it, and links to the overview as /api-docs.
 */
import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import ApiDocsPage, { docPathFor } from './index';

jest.mock('react-helmet-async', () => ({ Helmet: () => null, HelmetProvider: ({ children }) => children }));

const Where = () => <div data-testid="where">{useLocation().pathname}</div>;
const renderAt = (path) => render(
    <MemoryRouter initialEntries={[path]}>
        <Routes>
            <Route path="/api-docs" element={<><ApiDocsPage /><Where /></>} />
            <Route path="/api-docs/:slug" element={<><ApiDocsPage /><Where /></>} />
        </Routes>
    </MemoryRouter>,
);

beforeEach(() => {
    global.fetch = jest.fn(() => Promise.resolve({ ok: true, text: () => Promise.resolve('# Page\n\nText.') }));
});
afterEach(() => { delete global.fetch; });

it('gives the overview the address /api-docs and every other page /api-docs/<slug>', () => {
    expect(docPathFor('overview')).toBe('/api-docs');
    expect(docPathFor('ask')).toBe('/api-docs/ask');
});

it('keeps a reader who opens /api-docs at /api-docs', async () => {
    renderAt('/api-docs');
    await act(async () => { await Promise.resolve(); });
    expect(screen.getByTestId('where').textContent).toBe('/api-docs');
});

it('sends the /api-docs/overview alias to /api-docs', async () => {
    renderAt('/api-docs/overview');
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/api-docs'));
});

it('opens the overview from the sidebar at /api-docs', async () => {
    renderAt('/api-docs/ask');
    await act(async () => { await Promise.resolve(); });
    const overview = screen.getAllByRole('button', { name: 'Overview' }).find((el) => el.classList.contains('api-docs-nav-item'));
    fireEvent.click(overview);
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/api-docs'));
});
