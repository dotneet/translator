import type { QueuePriority } from './translationQueue';

const EXCLUDED_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'NOSCRIPT',
  'CODE',
  'PRE',
  'TEXTAREA'
]);

const NOISE_TEXT_PATTERN = /^[\p{P}\p{S}\d\s]+$/u;
const MIN_TEXT_LENGTH = 2;

export interface TranslationNodeState {
  id: string;
  originalText: string;
  translatedText: string | null;
}

interface RegisterNodeResult {
  isNew: boolean;
  translatedStateReset: boolean;
}

export function collectTextNodes(options: {
  root: Node;
  defaultPriority: QueuePriority;
  nodeStateMap: Map<Text, TranslationNodeState>;
  enqueueNode: (node: Text, priority: QueuePriority) => void;
  onTranslatedStateReset?: () => void;
}): number {
  if (!isObservableNode(options.root)) {
    return 0;
  }

  if (!options.root.isConnected) {
    return 0;
  }

  const candidates: Text[] = [];

  if (options.root.nodeType === Node.TEXT_NODE) {
    candidates.push(options.root as Text);
  } else if (
    options.root.nodeType === Node.ELEMENT_NODE ||
    options.root === document.body
  ) {
    const walker = document.createTreeWalker(
      options.root,
      NodeFilter.SHOW_TEXT
    );
    let current = walker.nextNode();
    while (current) {
      candidates.push(current as Text);
      current = walker.nextNode();
    }
  }

  let collected = 0;

  for (const textNode of candidates) {
    if (!shouldTranslateNode(textNode)) {
      continue;
    }

    const registerResult = registerNode(textNode, options.nodeStateMap);
    if (registerResult.translatedStateReset) {
      options.onTranslatedStateReset?.();
    }

    const state = options.nodeStateMap.get(textNode);
    if (!state) {
      continue;
    }

    if (state.translatedText === null) {
      options.enqueueNode(
        textNode,
        options.defaultPriority === 'normal'
          ? resolvePriority(textNode)
          : options.defaultPriority
      );
      collected += 1;
      continue;
    }

    if (registerResult.isNew) {
      options.enqueueNode(textNode, resolvePriority(textNode));
      collected += 1;
    }
  }

  return collected;
}

export function resolveObserveTarget(): Node | null {
  const candidates: unknown[] = [
    document.body,
    document.documentElement,
    document
  ];

  for (const candidate of candidates) {
    if (!isObservableNode(candidate)) {
      continue;
    }

    if ('isConnected' in candidate && candidate.isConnected === false) {
      continue;
    }

    return candidate;
  }

  return null;
}

export function isObservableNode(value: unknown): value is Node {
  if (!(value instanceof Node)) {
    return false;
  }

  const ownerDocument =
    value.nodeType === Node.DOCUMENT_NODE
      ? (value as Document)
      : value.ownerDocument;
  if (!ownerDocument) {
    return false;
  }

  return ownerDocument === document && ownerDocument.defaultView === window;
}

export function resolvePriority(node: Text): QueuePriority {
  const parent = node.parentElement;
  if (!parent) {
    return 'low';
  }

  const rect = parent.getBoundingClientRect();

  const isInViewport =
    rect.bottom >= 0 &&
    rect.right >= 0 &&
    rect.top <= window.innerHeight &&
    rect.left <= window.innerWidth;

  if (isInViewport) {
    return 'high';
  }

  const isNearViewport =
    rect.bottom >= -window.innerHeight * 0.5 &&
    rect.top <= window.innerHeight * 1.5;

  return isNearViewport ? 'normal' : 'low';
}

export function countConnectedSegments(
  nodeStateMap: Map<Text, TranslationNodeState>
): number {
  let count = 0;

  for (const node of nodeStateMap.keys()) {
    if (node.isConnected) {
      count += 1;
    }
  }

  return count;
}

function shouldTranslateNode(node: Text): boolean {
  if (!node.isConnected) {
    return false;
  }

  const rawText = node.textContent;
  if (!rawText) {
    return false;
  }

  const text = rawText.trim();

  if (text.length < MIN_TEXT_LENGTH) {
    return false;
  }

  if (NOISE_TEXT_PATTERN.test(text)) {
    return false;
  }

  const parent = node.parentElement;
  if (!parent) {
    return false;
  }

  if (parent.closest('[data-diipl-ignore="true"]')) {
    return false;
  }

  if (parent.closest('#diipl-quickbar-root, #diipl-toast-root')) {
    return false;
  }

  if (parent.closest('[translate="no"], .notranslate')) {
    return false;
  }

  if (
    parent.closest(
      '[contenteditable="true"], [contenteditable="plaintext-only"]'
    )
  ) {
    return false;
  }

  const active = document.activeElement;
  if (
    active instanceof HTMLElement &&
    (active.matches('input, textarea') || active.isContentEditable) &&
    active.contains(parent)
  ) {
    return false;
  }

  let element: HTMLElement | null = parent;

  while (element) {
    if (EXCLUDED_TAGS.has(element.tagName)) {
      return false;
    }
    element = element.parentElement;
  }

  return true;
}

function registerNode(
  node: Text,
  nodeStateMap: Map<Text, TranslationNodeState>
): RegisterNodeResult {
  const text = node.textContent ?? '';
  const current = nodeStateMap.get(node);

  if (!current) {
    nodeStateMap.set(node, {
      id: crypto.randomUUID(),
      originalText: text,
      translatedText: null
    });
    return {
      isNew: true,
      translatedStateReset: false
    };
  }

  if (current.translatedText !== null && text === current.translatedText) {
    return {
      isNew: false,
      translatedStateReset: false
    };
  }

  if (current.originalText !== text) {
    const translatedStateReset = current.translatedText !== null;
    current.originalText = text;
    current.translatedText = null;

    return {
      isNew: true,
      translatedStateReset
    };
  }

  return {
    isNew: false,
    translatedStateReset: false
  };
}
