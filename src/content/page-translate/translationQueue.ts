export type QueuePriority = 'high' | 'normal' | 'low';

export interface QueueNodeState {
  originalText: string;
  translatedText: string | null;
}

interface TranslationQueueOptions<TNode, TState extends QueueNodeState> {
  maxSegmentsPerBatch: number;
  maxBatchBytes: number;
  encodeByteLength: (text: string) => number;
  getNodeState: (node: TNode) => TState | undefined;
  isConnected: (node: TNode) => boolean;
}

export class TranslationQueue<TNode, TState extends QueueNodeState> {
  private readonly queues: Record<QueuePriority, TNode[]> = {
    high: [],
    normal: [],
    low: []
  };

  private readonly queuedNodes = new Set<TNode>();
  private readonly processingNodes = new Set<TNode>();

  constructor(
    private readonly options: TranslationQueueOptions<TNode, TState>
  ) {}

  enqueue(node: TNode, priority: QueuePriority): void {
    if (this.queuedNodes.has(node) || this.processingNodes.has(node)) {
      return;
    }

    this.queues[priority].push(node);
    this.queuedNodes.add(node);
  }

  dequeueBatch(): TNode[] {
    const batch: TNode[] = [];
    let payloadBytes = 0;

    while (batch.length < this.options.maxSegmentsPerBatch) {
      const node = this.dequeueNode();
      if (!node) {
        break;
      }

      const state = this.options.getNodeState(node);
      if (!state) {
        this.processingNodes.delete(node);
        continue;
      }

      const bytes = this.options.encodeByteLength(state.originalText);
      if (
        batch.length > 0 &&
        payloadBytes + bytes > this.options.maxBatchBytes
      ) {
        this.processingNodes.delete(node);
        this.enqueue(node, 'high');
        break;
      }

      payloadBytes += bytes;
      batch.push(node);
    }

    return batch;
  }

  complete(node: TNode): void {
    this.processingNodes.delete(node);
  }

  clear(): void {
    this.queues.high.length = 0;
    this.queues.normal.length = 0;
    this.queues.low.length = 0;
    this.queuedNodes.clear();
    this.processingNodes.clear();
  }

  get pendingCount(): number {
    return (
      this.queues.high.length +
      this.queues.normal.length +
      this.queues.low.length
    );
  }

  get processingCount(): number {
    return this.processingNodes.size;
  }

  get hasActiveWork(): boolean {
    return this.pendingCount > 0 || this.processingCount > 0;
  }

  private dequeueNode(): TNode | null {
    const priorities: QueuePriority[] = ['high', 'normal', 'low'];

    for (const priority of priorities) {
      const queue = this.queues[priority];
      while (queue.length > 0) {
        const candidate = queue.shift();
        if (!candidate) {
          continue;
        }

        this.queuedNodes.delete(candidate);

        if (!this.options.isConnected(candidate)) {
          continue;
        }

        const state = this.options.getNodeState(candidate);
        if (!state || state.translatedText !== null) {
          continue;
        }

        this.processingNodes.add(candidate);
        return candidate;
      }
    }

    return null;
  }
}
