/**
 * Billing lists every payment, however many API charges came after it (prod report 2026-12-15:
 * it read the newest 200 lines of every kind and filtered here, so the payments fell off).
 */
import axios from '../utils/axiosConfig';
import { fetchBilling } from './balance';

jest.mock('../utils/axiosConfig', () => ({ get: jest.fn() }));

const line = (id, kind) => ({ id, kind, amount_usd: kind === 'charge' ? -0.1 : 10, created_at: '2026-12-01T00:00:00Z' });

beforeEach(() => jest.clearAllMocks());

it('asks for the billing kinds only', async () => {
    axios.get.mockResolvedValue({ data: { items: [line('t1', 'topup'), line('r1', 'refund')], total: 2 } });
    const rows = await fetchBilling();
    expect(axios.get).toHaveBeenCalledTimes(1);
    expect(axios.get.mock.calls[0][1].params).toMatchObject({ kind: 'topup,refund', offset: 0, limit: 200 });
    expect(rows.map((r) => [r.id, r.status])).toEqual([['t1', 'Paid'], ['r1', 'Refunded']]);
});

it('follows the pages when the backend does not filter, and keeps only payments', async () => {
    const charges = (n, from) => Array.from({ length: n }, (_, i) => line(`c${from + i}`, 'charge'));
    axios.get
        .mockResolvedValueOnce({ data: { items: charges(200, 0), total: 450 } })
        .mockResolvedValueOnce({ data: { items: charges(200, 200), total: 450 } })
        .mockResolvedValueOnce({ data: { items: [...charges(49, 400), line('t1', 'topup')], total: 450 } });
    const rows = await fetchBilling();
    expect(axios.get.mock.calls.map((c) => c[1].params.offset)).toEqual([0, 200, 400]);
    expect(rows.map((r) => r.id)).toEqual(['t1']);
});

it('is null when the server cannot be read', async () => {
    axios.get.mockRejectedValue(new Error('500'));
    expect(await fetchBilling()).toBeNull();
});
