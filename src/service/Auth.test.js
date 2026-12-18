import axios from 'axios';

import { loginWithGoogle, logout, updateAvatar, verifyCode } from './Auth';

jest.mock('axios');

describe('updateAvatar', () => {
  beforeEach(() => {
    localStorage.clear();
    jest.clearAllMocks();
  });

  it('updates the cached profile when the deployed endpoint returns only a message', async () => {
    localStorage.setItem('user', JSON.stringify({ id: 7, username: 'Ada', avatar_id: 1 }));
    axios.put.mockResolvedValue({ data: { message: 'Saved' } });

    const result = await updateAvatar(12);

    expect(axios.put).toHaveBeenCalledWith('/api/v1/email-auth/avatar', { avatar_id: 12 });
    expect(result).toMatchObject({ success: true, user: { id: 7, avatar_id: 12 } });
    expect(JSON.parse(localStorage.getItem('user'))).toMatchObject({ id: 7, avatar_id: 12 });
  });

  it('uses the authoritative user when the endpoint returns one', async () => {
    localStorage.setItem('user', JSON.stringify({ id: 7, avatar_id: 1 }));
    axios.put.mockResolvedValue({
      data: { user: { id: 7, avatar_id: 5, tier: 'pro' } },
    });

    const result = await updateAvatar(5);

    expect(result.user).toEqual({ id: 7, avatar_id: 5, tier: 'pro' });
    expect(JSON.parse(localStorage.getItem('user'))).toEqual(result.user);
  });
});

describe('signing in with an invite code', () => {
  const signedIn = (referral) => ({
    data: {
      access_token: 't', token_type: 'bearer', user: { id: 42 }, referral,
    },
  });

  beforeEach(() => {
    localStorage.clear();
    jest.clearAllMocks();
  });

  it('sends the stored code, with cookies, and drops it once signed in', async () => {
    localStorage.setItem('glkb_referral_code', 'K3XA9QPM');
    axios.post.mockResolvedValue(signedIn({ applied: true, credits: 200, reason: null }));

    const result = await verifyCode('friend@example.com', '123456');

    expect(axios.post).toHaveBeenCalledWith(
      '/api/v1/email-auth/verify',
      { email: 'friend@example.com', code: '123456', referral_code: 'K3XA9QPM' },
      { withCredentials: true },
    );
    expect(result.referral).toEqual({ applied: true, credits: 200, reason: null, pending: false });
    expect(localStorage.getItem('glkb_referral_code')).toBeNull();
  });

  it('drops the code even when it did not apply', async () => {
    localStorage.setItem('glkb_referral_code', 'K3XA9QPM');
    axios.post.mockResolvedValue(signedIn({ applied: false, credits: 0, reason: 'not_new_account' }));

    const result = await loginWithGoogle('google-id-token');

    expect(axios.post).toHaveBeenCalledWith(
      '/api/v1/email-auth/google',
      { credential: 'google-id-token', referral_code: 'K3XA9QPM' },
      { withCredentials: true },
    );
    expect(result.referral.applied).toBe(false);
    expect(localStorage.getItem('glkb_referral_code')).toBeNull();
  });

  it('sends no referral_code field when there is none, and reads a null referral', async () => {
    axios.post.mockResolvedValue(signedIn(null));

    const result = await verifyCode('a@b.c', '123456');

    expect(axios.post.mock.calls[0][1]).toEqual({ email: 'a@b.c', code: '123456' });
    expect(result.referral).toBeNull();
  });

  it('keeps the code when the sign-in fails, for the retry', async () => {
    localStorage.setItem('glkb_referral_code', 'K3XA9QPM');
    axios.post.mockRejectedValue({ response: { data: { detail: 'Invalid code' } } });

    const result = await verifyCode('friend@example.com', '000000');

    expect(result.success).toBe(false);
    expect(localStorage.getItem('glkb_referral_code')).toBe('K3XA9QPM');
  });
});

// Prod report 2026-12-15: after signing out, the next account on the same browser saw the
// previous one's name and recent conversations.
describe('logout', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    jest.clearAllMocks();
  });

  const seed = () => {
    localStorage.setItem('access_token', 't');
    localStorage.setItem('token_type', 'bearer');
    localStorage.setItem('user', JSON.stringify({ id: 7 }));
    localStorage.setItem('llmSessionIds', '{"h1":"s1"}');
    localStorage.setItem('glkbRunsInFlight', '{"h1":{}}');
    localStorage.setItem('glkb_investigate_conversations', '["h1"]');
    localStorage.setItem('glkb_effort', 'high');
    localStorage.setItem('glkb_service_tier', 'premium');
    sessionStorage.setItem('account_display_name', 'Ada');
    sessionStorage.setItem('llmConversations', '[{"id":"h1"}]');
  };

  it.each([
    ['the server answers', () => axios.post.mockResolvedValue({ data: {} })],
    ['the server call fails', () => axios.post.mockRejectedValue(new Error('offline'))],
  ])('forgets the account, and keeps the browser\'s preferences, when %s', async (_, server) => {
    seed();
    server();
    await logout();
    ['access_token', 'token_type', 'user', 'llmSessionIds', 'glkbRunsInFlight', 'glkb_investigate_conversations']
      .forEach((key) => expect(localStorage.getItem(key)).toBeNull());
    expect(sessionStorage.length).toBe(0);
    expect(localStorage.getItem('glkb_effort')).toBe('high');
    expect(localStorage.getItem('glkb_service_tier')).toBe('premium');
  });
});
