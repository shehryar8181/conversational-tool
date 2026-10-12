import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

describe('product analytics summarize concurrency (M53)', () => {
  it('runs independent aggregate queries via Promise.all', () => {
    const sourcePath = fileURLToPath(
      new URL('./product-analytics-repository.ts', import.meta.url),
    );
    const source = readFileSync(sourcePath, 'utf8');
    expect(source).toContain('await Promise.all([');
  });

  it('defines a user_id+event_name index for hot-path feature lookups', () => {
    const schemaPath = fileURLToPath(
      new URL('../schema/product-analytics-events.ts', import.meta.url),
    );
    const source = readFileSync(schemaPath, 'utf8');
    expect(source).toContain('product_analytics_events_user_name_idx');
  });
});
