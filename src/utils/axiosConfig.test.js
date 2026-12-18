/**
 * Guest requests carry the backend's `glkb_guest` cookie (prod report 2026-12-15: the API is
 * another site, and without credentials the browser never kept it, so each request was a new
 * guest with ten fresh credits).
 */
import axios from './axiosConfig';

const run = (config) => axios.interceptors.request.handlers
    .filter(Boolean)
    .reduce((acc, h) => h.fulfilled(acc), { headers: {}, ...config });

beforeEach(() => localStorage.clear());

it.each([
    '/api/v1/new-llm-agent/stream',
    '/api/v1/new-llm-agent/side-chat',
    '/api/v1/tier/guest-me',
])('a guest\'s %s is sent with credentials', (url) => {
    expect(run({ url }).withCredentials).toBe(true);
});

it('a signed-in reader is known by the token, not the cookie', () => {
    localStorage.setItem('access_token', 't');
    const config = run({ url: '/api/v1/new-llm-agent/stream' });
    expect(config.headers.Authorization).toBe('bearer t');
    expect(config.withCredentials).toBeUndefined();
});

it('other requests are unchanged', () => {
    expect(run({ url: '/api/v1/search/articles' }).withCredentials).toBeUndefined();
});
