import { describe, expect, it } from 'vitest';

import type { PlanDefinition } from './index.js';

describe('@project/billing', () => {
  it('exports billing abstraction types without Stripe', () => {
    const plan: PlanDefinition = {
      id: 'free',
      entitlements: ['sessions.basic'],
    };
    expect(plan.id).toBe('free');
  });
});
