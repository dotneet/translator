import { describe, expect, it } from 'vitest';
import { TranslationQueue } from './translationQueue';

interface MockNode {
  id: string;
  isConnected: boolean;
}

interface MockState {
  originalText: string;
  translatedText: string | null;
}

function setupQueue(
  stateMap: Map<MockNode, MockState>,
  options?: {
    maxSegmentsPerBatch?: number;
    maxBatchBytes?: number;
  }
): TranslationQueue<MockNode, MockState> {
  return new TranslationQueue<MockNode, MockState>({
    maxSegmentsPerBatch: options?.maxSegmentsPerBatch ?? 10,
    maxBatchBytes: options?.maxBatchBytes ?? 100,
    encodeByteLength: (text) => text.length,
    getNodeState: (node) => stateMap.get(node),
    isConnected: (node) => node.isConnected
  });
}

describe('TranslationQueue', () => {
  it('dequeues in high -> normal -> low priority order', () => {
    const stateMap = new Map<MockNode, MockState>();

    const high: MockNode = { id: 'high', isConnected: true };
    const normal: MockNode = { id: 'normal', isConnected: true };
    const low: MockNode = { id: 'low', isConnected: true };

    stateMap.set(high, { originalText: 'h', translatedText: null });
    stateMap.set(normal, { originalText: 'n', translatedText: null });
    stateMap.set(low, { originalText: 'l', translatedText: null });

    const queue = setupQueue(stateMap);
    queue.enqueue(low, 'low');
    queue.enqueue(normal, 'normal');
    queue.enqueue(high, 'high');

    const batch = queue.dequeueBatch();

    expect(batch).toEqual([high, normal, low]);
  });

  it('splits batch when max bytes exceeded and re-enqueues overflow node', () => {
    const stateMap = new Map<MockNode, MockState>();

    const first: MockNode = { id: 'first', isConnected: true };
    const overflow: MockNode = { id: 'overflow', isConnected: true };

    stateMap.set(first, { originalText: '12345', translatedText: null });
    stateMap.set(overflow, { originalText: '67890', translatedText: null });

    const queue = setupQueue(stateMap, {
      maxBatchBytes: 8
    });

    queue.enqueue(first, 'normal');
    queue.enqueue(overflow, 'normal');

    const firstBatch = queue.dequeueBatch();
    expect(firstBatch).toEqual([first]);

    firstBatch.forEach((node) => {
      queue.complete(node);
    });

    const secondBatch = queue.dequeueBatch();
    expect(secondBatch).toEqual([overflow]);
  });

  it('skips disconnected or already translated nodes', () => {
    const stateMap = new Map<MockNode, MockState>();

    const disconnected: MockNode = { id: 'disconnected', isConnected: false };
    const translated: MockNode = { id: 'translated', isConnected: true };
    const pending: MockNode = { id: 'pending', isConnected: true };

    stateMap.set(disconnected, { originalText: 'a', translatedText: null });
    stateMap.set(translated, { originalText: 'b', translatedText: 'done' });
    stateMap.set(pending, { originalText: 'c', translatedText: null });

    const queue = setupQueue(stateMap);
    queue.enqueue(disconnected, 'high');
    queue.enqueue(translated, 'high');
    queue.enqueue(pending, 'high');

    const batch = queue.dequeueBatch();

    expect(batch).toEqual([pending]);
  });
});
