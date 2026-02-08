import { APP_GRADIENTS, APP_THEME } from '../../shared/appTheme';
import { t } from '../../shared/i18n';

const QUICKBAR_ID = 'diipl-quickbar-root';

export interface Quickbar {
  container: HTMLDivElement;
  translateButton: HTMLButtonElement;
  copyButton: HTMLButtonElement;
  panelButton: HTMLButtonElement;
  mount: () => void;
  show: (rect: DOMRect) => void;
  hide: () => void;
  isVisible: () => boolean;
  contains: (node: Node) => boolean;
}

export function createQuickbar(options: {
  onTranslateClick: () => void;
  onCopyClick: () => void;
  onOpenPanelClick: () => void;
}): Quickbar {
  const container = document.createElement('div');
  container.id = QUICKBAR_ID;
  container.dataset.diiplIgnore = 'true';
  container.setAttribute('translate', 'no');
  container.style.position = 'fixed';
  container.style.zIndex = '2147483647';
  container.style.display = 'flex';
  container.style.gap = '6px';
  container.style.padding = '7px';
  container.style.background = APP_GRADIENTS.quickbarBackground;
  container.style.border = '1px solid rgba(255, 255, 255, 0.34)';
  container.style.borderRadius = '999px';
  container.style.boxShadow = '0 14px 30px rgba(47, 61, 115, 0.34)';
  container.style.opacity = '0';
  container.style.pointerEvents = 'none';
  container.style.transition = 'opacity 120ms ease';

  const translateButton = createQuickbarButton(
    t('quickbar_action_translate_now')
  );
  translateButton.addEventListener('click', options.onTranslateClick);

  const copyButton = createQuickbarButton(t('quickbar_action_copy'));
  copyButton.addEventListener('click', options.onCopyClick);

  const panelButton = createQuickbarButton(t('quickbar_action_open_panel'));
  panelButton.addEventListener('click', options.onOpenPanelClick);

  [translateButton, copyButton, panelButton].forEach((button) => {
    button.addEventListener('mousedown', (event) => {
      event.preventDefault();
    });
  });

  container.append(translateButton, copyButton, panelButton);

  function mount(): void {
    if (document.getElementById(QUICKBAR_ID)) {
      return;
    }

    document.documentElement.appendChild(container);
  }

  function show(rect: DOMRect): void {
    position(rect);
    container.style.opacity = '1';
    container.style.pointerEvents = 'auto';
  }

  function hide(): void {
    container.style.opacity = '0';
    container.style.pointerEvents = 'none';
  }

  function isVisible(): boolean {
    return container.style.pointerEvents !== 'none';
  }

  function contains(node: Node): boolean {
    return container.contains(node);
  }

  function position(rect: DOMRect): void {
    const containerWidth = container.offsetWidth || 260;
    const containerHeight = container.offsetHeight || 48;
    const centerX = rect.left + rect.width / 2;
    const desiredLeft = centerX - containerWidth / 2;
    const left = clamp(desiredLeft, 8, window.innerWidth - containerWidth - 8);
    const top =
      rect.top - containerHeight - 10 < 8
        ? rect.bottom + 10
        : rect.top - containerHeight - 10;

    container.style.left = `${Math.round(left)}px`;
    container.style.top = `${Math.round(top)}px`;
  }

  return {
    container,
    translateButton,
    copyButton,
    panelButton,
    mount,
    show,
    hide,
    isVisible,
    contains
  };
}

function createQuickbarButton(label: string): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.style.border = '1px solid rgba(255, 255, 255, 0.24)';
  button.style.borderRadius = '999px';
  button.style.padding = '8px 12px';
  button.style.background = APP_GRADIENTS.quickbarButton;
  button.style.color = APP_THEME.cloud;
  button.style.fontSize = '12px';
  button.style.fontWeight = '700';
  button.style.boxShadow = 'inset 0 1px 0 rgba(255, 255, 255, 0.24)';
  button.style.cursor = 'pointer';
  button.style.minHeight = '44px';
  button.style.whiteSpace = 'nowrap';
  return button;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
