import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import '@testing-library/jest-dom';
import { getChatHistoryDetailByPublicId, getChatHistoryDetail, listChatHistories } from '../../service/ChatHistory';
import LLMAgent from './index';

const mockAuth = { isAuthenticated: true, loading: false, openLoginModal: jest.fn() };
jest.mock('../Auth/AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('../AnswerGraph/AnswerGraphForMessage', () => () => null);
jest.mock('../../service/ChatHistory', () => ({
    getChatHistoryDetailByPublicId: jest.fn(),
    getChatHistoryDetail: jest.fn(),
    listChatHistories: jest.fn(),
}));
jest.mock('../../utils/axiosConfig', () => ({
    __esModule: true,
    default: { get: () => new Promise(() => {}), post: () => new Promise(() => {}) },
}));

beforeEach(() => {
    window.matchMedia = window.matchMedia || (() => ({
        matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {},
    }));
    global.ResizeObserver = global.ResizeObserver || class { observe() {} disconnect() {} };
    window.HTMLElement.prototype.scrollIntoView = jest.fn();
    window.HTMLElement.prototype.scrollTo = jest.fn();
    window.scrollTo = jest.fn();
    localStorage.clear();
    sessionStorage.clear();
    mockAuth.isAuthenticated = true;
    listChatHistories.mockResolvedValue({ histories: [{ hid: 42, public_id: 'recent' }] });
});

const page = () => (
    <HelmetProvider>
        <MemoryRouter initialEntries={['/chat/requested']}>
            <Link to="/chat/deleted">Open deleted link</Link>
            <Routes>
                <Route path="/chat/:publicId" element={<LLMAgent />} />
                <Route path="/chat" element={<div>Chat home</div>} />
            </Routes>
        </MemoryRouter>
    </HelmetProvider>
);

it.each([404, 422])('does not restore recent chat on a %s link', async status => {
    getChatHistoryDetailByPublicId.mockRejectedValue({ response: { status } });
    render(page());
    expect(await screen.findByText('Conversation not found')).toBeVisible();
    expect(getChatHistoryDetail).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Back to chat'));
    expect(screen.getByText('Chat home')).toBeVisible();
});

it('offers sign-in without querying private history and checks the link after login', async () => {
    mockAuth.isAuthenticated = false;
    const view = render(page());
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(mockAuth.openLoginModal).toHaveBeenCalled();
    expect(getChatHistoryDetailByPublicId).not.toHaveBeenCalled();
    mockAuth.isAuthenticated = true;
    getChatHistoryDetailByPublicId.mockRejectedValue({ response: { status: 404 } });
    view.rerender(page());
    expect(await screen.findByText('Conversation not found')).toBeVisible();
});

it('retries a temporary failure on the same link and displays the requested chat', async () => {
    const detail = { hid: 7, public_id: 'requested', messages: [
        { role: 'user', content: 'Requested question' }, { role: 'assistant', content: 'Requested answer' },
    ] };
    getChatHistoryDetailByPublicId.mockRejectedValueOnce({ response: { status: 503 } }).mockResolvedValue(detail);
    getChatHistoryDetail.mockResolvedValue(detail);
    render(page());
    fireEvent.click(await screen.findByText('Try again'));
    expect(await screen.findByText('Requested answer')).toBeVisible();
    expect(getChatHistoryDetailByPublicId).toHaveBeenLastCalledWith('requested');

    getChatHistoryDetailByPublicId.mockRejectedValueOnce({ response: { status: 404 } });
    fireEvent.click(screen.getByText('Open deleted link'));
    expect(screen.queryByText('Requested answer')).not.toBeInTheDocument();
    expect(await screen.findByText('Conversation not found')).toBeVisible();
    expect(screen.queryByText('Requested answer')).not.toBeInTheDocument();
});
