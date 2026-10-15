import { describe, expect, it } from 'vitest';

import {
  isCheckoutPlanId,
  listCheckoutPlanOptions,
  type PlanDefinition,
} from './index.js';

describe('@project/billing', () => {
  it('exports plan abstraction types', () => {
    const plan: PlanDefinition = {
      id: 'free',
      entitlements: ['sessions.basic'],
    };
    expect(plan.id).toBe('free');
  });

  it('lists checkout options from the server catalog', () => {
    expect(isCheckoutPlanId('pro')).toBe(true);
    expect(isCheckoutPlanId('enterprise')).toBe(false);
    const options = listCheckoutPlanOptions({ pro: 'pri_test' }, true);
    expect(options).toHaveLength(1);
    expect(options[0]?.available).toBe(true);
  });
});
