import { APP_GRADIENTS, APP_THEME } from '../../shared/appTheme';
import type {
  PageTranslateControlAction,
  PageTranslateSettings
} from '../../shared/types';

const PAGE_TRANSLATE_BAR_ID = 'diipl-page-translate-bar';

interface TranslationBarElements {
  container: HTMLDivElement;
  status: HTMLDivElement;
  progress: HTMLDivElement;
  progressFill: HTMLDivElement;
  config: HTMLDivElement;
  pauseResumeButton: HTMLButtonElement;
  toggleOriginalButton: HTMLButtonElement;
}

export interface PageTranslateBarState {
  isActive: boolean;
  isPaused: boolean;
  showingOriginal: boolean;
  statusDetail: string;
  translatedSegments: number;
  totalSegments: number;
  pendingSegments: number;
  processingSegments: number;
  workerCount: number;
  sourceLanguageLabel: string;
  targetLanguageLabel: string;
  settings: PageTranslateSettings;
}

export class PageTranslateBarView {
  private elements: TranslationBarElements | null = null;
  private pauseAction: PageTranslateControlAction = 'pause';

  constructor(
    private readonly handlers: {
      onAction: (action: PageTranslateControlAction) => void;
      onExcludeHost: () => void;
    }
  ) {}

  ensure(): void {
    if (this.elements?.container.isConnected) {
      return;
    }

    const container = document.createElement('div');
    container.id = PAGE_TRANSLATE_BAR_ID;
    container.dataset.diiplIgnore = 'true';
    container.setAttribute('translate', 'no');
    container.style.position = 'fixed';
    container.style.top = '12px';
    container.style.left = '50%';
    container.style.transform = 'translateX(-50%)';
    container.style.width = 'min(920px, calc(100vw - 20px))';
    container.style.zIndex = '2147483647';
    container.style.padding = '10px 12px';
    container.style.borderRadius = '14px';
    container.style.border = `1px solid ${APP_THEME.border}`;
    container.style.background = APP_GRADIENTS.barBackground;
    container.style.boxShadow = '0 12px 30px rgba(47, 61, 115, 0.25)';
    container.style.display = 'grid';
    container.style.gap = '8px';
    container.style.fontFamily = 'Noto Sans JP, Hiragino Sans, sans-serif';
    container.style.color = APP_THEME.text;

    const status = document.createElement('div');
    status.style.fontSize = '13px';
    status.style.fontWeight = '700';

    const progress = document.createElement('div');
    progress.style.fontSize = '12px';
    progress.style.color = APP_THEME.textMuted;

    const progressTrack = document.createElement('div');
    progressTrack.style.width = '100%';
    progressTrack.style.height = '8px';
    progressTrack.style.borderRadius = '999px';
    progressTrack.style.background = '#d9ebf9';
    progressTrack.style.overflow = 'hidden';

    const progressFill = document.createElement('div');
    progressFill.style.width = '0%';
    progressFill.style.height = '100%';
    progressFill.style.borderRadius = '999px';
    progressFill.style.background = APP_GRADIENTS.progressActive;
    progressFill.style.transition = 'width 180ms ease';

    progressTrack.appendChild(progressFill);

    const config = document.createElement('div');
    config.style.fontSize = '11px';
    config.style.color = APP_THEME.textMuted;

    const actions = document.createElement('div');
    actions.style.display = 'flex';
    actions.style.flexWrap = 'wrap';
    actions.style.gap = '8px';

    const pauseResumeButton = this.createActionButton('一時停止', () => {
      this.handlers.onAction(this.pauseAction);
    });

    const toggleOriginalButton = this.createActionButton('原文表示', () => {
      this.handlers.onAction('toggle-original');
    });

    const retranslateButton = this.createActionButton('再翻訳', () => {
      this.handlers.onAction('retranslate');
    });

    const excludeHostButton = this.createActionButton(
      'このサイトを翻訳しない',
      () => {
        this.handlers.onExcludeHost();
      }
    );

    const closeButton = this.createActionButton('閉じる', () => {
      this.handlers.onAction('close');
    });

    actions.append(
      pauseResumeButton,
      toggleOriginalButton,
      retranslateButton,
      excludeHostButton,
      closeButton
    );

    container.append(status, progress, progressTrack, config, actions);
    document.documentElement.appendChild(container);

    this.elements = {
      container,
      status,
      progress,
      progressFill,
      config,
      pauseResumeButton,
      toggleOriginalButton
    };
  }

  remove(): void {
    this.elements?.container.remove();
    this.elements = null;
  }

  update(state: PageTranslateBarState): void {
    if (!this.elements) {
      return;
    }

    const hasActiveWork =
      state.pendingSegments > 0 ||
      state.processingSegments > 0 ||
      state.workerCount > 0;
    const completedSegments = Math.min(
      state.translatedSegments,
      state.totalSegments
    );

    let statusTitle = 'このページを翻訳';

    if (!state.isActive) {
      statusTitle = 'ページ翻訳を停止中';
    } else if (state.isPaused) {
      statusTitle = '翻訳を一時停止中';
    } else if (hasActiveWork) {
      statusTitle = '翻訳中';
    } else {
      statusTitle = '翻訳完了';
    }

    const detail = state.statusDetail ? ` - ${state.statusDetail}` : '';
    this.elements.status.textContent = `${statusTitle}${detail}`;
    this.elements.progress.textContent = `進捗: ${completedSegments}/${state.totalSegments} セグメント`;

    if (!state.isActive || state.totalSegments === 0) {
      this.elements.progressFill.style.width = '0%';
    } else {
      const progressPercent = Math.min(
        100,
        Math.max(0, Math.round((completedSegments / state.totalSegments) * 100))
      );
      this.elements.progressFill.style.width = `${progressPercent}%`;
    }

    if (state.isPaused) {
      this.elements.progressFill.style.background = APP_THEME.paused;
    } else if (hasActiveWork) {
      this.elements.progressFill.style.background =
        APP_GRADIENTS.progressActive;
    } else {
      this.elements.progressFill.style.background = APP_THEME.success;
    }

    const model =
      state.settings.modelByProvider[state.settings.provider] ??
      'unknown-model';
    this.elements.config.textContent = `言語: ${state.sourceLanguageLabel} -> ${state.targetLanguageLabel} | Provider: ${state.settings.provider} | Model: ${model}`;

    this.pauseAction = state.isPaused ? 'resume' : 'pause';
    this.elements.pauseResumeButton.textContent = state.isPaused
      ? '再開'
      : '一時停止';
    this.elements.toggleOriginalButton.textContent = state.showingOriginal
      ? '翻訳表示'
      : '原文表示';
  }

  private createActionButton(
    label: string,
    onClick: () => void
  ): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.style.minHeight = '44px';
    button.style.padding = '0 12px';
    button.style.borderRadius = '10px';
    button.style.border = `1px solid ${APP_THEME.border}`;
    button.style.background = APP_THEME.skySoft;
    button.style.color = APP_THEME.text;
    button.style.fontSize = '12px';
    button.style.fontWeight = '700';
    button.style.cursor = 'pointer';
    button.addEventListener('click', onClick);
    return button;
  }
}
