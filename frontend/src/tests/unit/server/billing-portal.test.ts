import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@clerk/nextjs/server', () => ({ auth: async () => ({ userId: 'user_1' }) }));
const create = vi.fn();
vi.mock('@/lib/server/billing', () => ({
  isBillingConfigured: () => true,
  forgetPlan: () => {},
  polar: () => ({ customerSessions: { create } }),
}));

import { GET as portal } from '@/app/api/billing/portal/route';

afterEach(() => create.mockReset());

describe('GET /api/billing/portal', () => {
  it('returns to the billing page asking for a fresh status', async () => {
    create.mockResolvedValue({ customer_portal_url: 'https://polar.example/portal' });
    const res = await portal(new Request('http://localhost/api/billing/portal'));
    expect(res.status).toBe(303);
    expect(create.mock.calls[0][0].return_url).toBe('http://localhost/billing?from=portal');
  });
});
