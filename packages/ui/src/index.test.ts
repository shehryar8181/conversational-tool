import { describe, expect, it } from 'vitest';

import * as ui from './index.js';

describe('@project/ui exports', () => {
  it('exports presentational primitives and utilities', () => {
    expect(typeof ui.Stack).toBe('function');
    expect(typeof ui.Button).toBe('function');
    expect(typeof ui.Input).toBe('function');
    expect(typeof ui.FormField).toBe('function');
    expect(typeof ui.PasswordInput).toBe('function');
    expect(typeof ui.AlertDialog).toBe('function');
    expect(typeof ui.ThemeProvider).toBe('function');
    expect(typeof ui.cn).toBe('function');
    expect(ui.cn('px-2', 'px-4')).toBe('px-4');
  });
});
