import { describe, expect, it } from 'vitest';
import { getNextRetryDelayMs } from './retryPolicy';

describe('getNextRetryDelayMs', () => {
  it('returns exponential backoff delay while under retry limit', () => {
    expect(getNextRetryDelayMs(0, 3)).toBe(250);
    expect(getNextRetryDelayMs(1, 3)).toBe(500);
    expect(getNextRetryDelayMs(2, 3)).toBe(1000);
  });

  it('returns null when retry count reaches limit', () => {
    expect(getNextRetryDelayMs(3, 3)).toBeNull();
    expect(getNextRetryDelayMs(4, 3)).toBeNull();
  });
});
