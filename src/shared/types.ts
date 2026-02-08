export type LanguageCode =
  | 'ja'
  | 'en'
  | 'zh'
  | 'ko'
  | 'es'
  | 'fr'
  | 'de'
  | 'it'
  | 'pt'
  | 'ru'
  | 'ar'
  | 'hi';

export type TargetLanguageCode = LanguageCode | 'auto';
export type SourceLanguageCode = LanguageCode | 'auto';
export type UiLocale = 'ja' | 'en';

export type PanelTab = 'translate' | 'history';

export type TranslateProvider = 'openai' | 'anthropic' | 'openrouter';

export type OpenAIReasoningEffort = 'minimal' | 'low' | 'medium' | 'high';

export type PageTranslateControlAction =
  | 'start'
  | 'pause'
  | 'resume'
  | 'toggle-original'
  | 'retranslate'
  | 'close';

export interface TranslationResult {
  id: string;
  sourceText: string;
  sourceLanguage: LanguageCode;
  targetLanguage: LanguageCode;
  translatedText: string;
  createdAt: number;
  sourceUrl?: string;
}

export interface PendingTranslation {
  id: string;
  sourceText: string;
  sourceUrl?: string;
  createdAt: number;
}

export interface ExtensionSettings {
  targetLanguage: TargetLanguageCode;
  saveHistory: boolean;
  excludedDomains: string[];
}

export interface TranslationStyleProfile {
  id: string;
  name: string;
  prompt: string;
}

export interface PageTranslateSettings {
  enabled: boolean;
  autoTranslateLanguages: string[];
  excludedHosts: string[];
  defaultTargetLang: TargetLanguageCode;
  provider: TranslateProvider;
  modelByProvider: Record<TranslateProvider, string>;
  openRouterCustomModels: string[];
  apiKeys: Record<TranslateProvider, string>;
  openAIReasoningEffort: OpenAIReasoningEffort;
  translationStyleProfiles: TranslationStyleProfile[];
  defaultTranslationStyleId: string;
  sidepanelInputStyleId: string;
}

export interface AppState {
  currentResult: TranslationResult | null;
  pendingTranslation: PendingTranslation | null;
  history: TranslationResult[];
  settings: ExtensionSettings;
  panelTab: PanelTab;
}

export interface RuntimeSuccess<T> {
  ok: true;
  data: T;
}

export interface RuntimeFailure {
  ok: false;
  error: string;
}

export type RuntimeResponse<T> = RuntimeSuccess<T> | RuntimeFailure;

export type CommandMode = 'translate';

export type RuntimeRequest =
  | {
      type: 'TRANSLATE_TEXT';
      payload: {
        text: string;
        sourceUrl?: string;
        sourceLanguage?: SourceLanguageCode;
        styleProfileId?: string;
      };
    }
  | {
      type: 'OPEN_SIDE_PANEL';
      payload?: {
        panelTab?: PanelTab;
        tabId?: number;
      };
    }
  | {
      type: 'TRANSLATE_PAGE_SEGMENTS';
      payload: {
        texts: string[];
        sourceUrl?: string;
      };
    }
  | {
      type: 'GET_APP_STATE';
    }
  | {
      type: 'GET_SETTINGS';
    }
  | {
      type: 'SAVE_SETTINGS';
      payload: {
        settings: ExtensionSettings;
      };
    }
  | {
      type: 'GET_PAGE_TRANSLATE_SETTINGS';
    }
  | {
      type: 'SAVE_PAGE_TRANSLATE_SETTINGS';
      payload: {
        settings: PageTranslateSettings;
      };
    }
  | {
      type: 'PAGE_TRANSLATE_CONTROL';
      payload: {
        action: PageTranslateControlAction;
        tabId?: number;
      };
    }
  | {
      type: 'GET_HISTORY';
    }
  | {
      type: 'CLEAR_HISTORY';
    }
  | {
      type: 'SET_CURRENT_RESULT';
      payload: {
        id: string;
      };
    }
  | {
      type: 'SET_PANEL_TAB';
      payload: {
        panelTab: PanelTab;
      };
    };

export interface SelectionCommandMessage {
  type: 'EXECUTE_SELECTION_COMMAND';
  payload: {
    mode: CommandMode;
  };
}

export interface PageTranslateCommandMessage {
  type: 'EXECUTE_PAGE_TRANSLATE_COMMAND';
  payload: {
    action: PageTranslateControlAction;
  };
}

export type TabCommandMessage =
  | SelectionCommandMessage
  | PageTranslateCommandMessage;
