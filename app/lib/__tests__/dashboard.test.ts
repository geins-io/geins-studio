// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { greetingPeriod } from '../dashboard';

describe('greetingPeriod', () => {
  it('splits the day at noon and 18:00', () => {
    expect(greetingPeriod(new Date(2026, 10, 24, 0, 0))).toBe('morning');
    expect(greetingPeriod(new Date(2026, 10, 24, 11, 59))).toBe('morning');
    expect(greetingPeriod(new Date(2026, 10, 24, 12, 0))).toBe('afternoon');
    expect(greetingPeriod(new Date(2026, 10, 24, 17, 59))).toBe('afternoon');
    expect(greetingPeriod(new Date(2026, 10, 24, 18, 0))).toBe('evening');
  });
});
