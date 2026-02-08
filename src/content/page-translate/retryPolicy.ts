export function getNextRetryDelayMs(
  currentRetryCount: number,
  maxRetryCount: number
): number | null {
  if (currentRetryCount >= maxRetryCount) {
    return null;
  }

  return 250 * 2 ** currentRetryCount;
}
