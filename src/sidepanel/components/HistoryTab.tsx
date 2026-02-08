import { formatUiDateTime, t } from '../../shared/i18n';
import type { TranslationResult, UiLocale } from '../../shared/types';

interface HistoryTabProps {
  history: TranslationResult[];
  uiLocale: UiLocale;
  onClearAllHistory: () => void;
  onSelectHistory: (entry: TranslationResult) => void;
}

export function HistoryTab({
  history,
  uiLocale,
  onClearAllHistory,
  onSelectHistory
}: HistoryTabProps) {
  return (
    <section className="section-stack">
      <article className="panel-card">
        <div className="card-header-row">
          <h2>{t('sidepanel_section_history')}</h2>
          <button
            type="button"
            className="ghost-button"
            onClick={onClearAllHistory}
            disabled={history.length === 0}
          >
            {t('sidepanel_action_clear_history')}
          </button>
        </div>

        {history.length === 0 ? (
          <p className="hint-text">{t('sidepanel_history_empty')}</p>
        ) : (
          <ul className="history-list">
            {history.map((entry) => (
              <li key={entry.id}>
                <button
                  type="button"
                  className="history-item"
                  onClick={() => {
                    onSelectHistory(entry);
                  }}
                >
                  <span className="history-time">
                    {formatUiDateTime(entry.createdAt, uiLocale)}
                  </span>
                  <span className="history-text">{entry.sourceText}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </article>
    </section>
  );
}
