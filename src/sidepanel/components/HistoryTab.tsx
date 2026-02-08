import type { TranslationResult } from '../../shared/types';

interface HistoryTabProps {
  history: TranslationResult[];
  onClearAllHistory: () => void;
  onSelectHistory: (entry: TranslationResult) => void;
}

export function HistoryTab({
  history,
  onClearAllHistory,
  onSelectHistory
}: HistoryTabProps) {
  return (
    <section className="section-stack">
      <article className="panel-card">
        <div className="card-header-row">
          <h2>履歴</h2>
          <button
            type="button"
            className="ghost-button"
            onClick={onClearAllHistory}
            disabled={history.length === 0}
          >
            履歴をクリア
          </button>
        </div>

        {history.length === 0 ? (
          <p className="hint-text">履歴はまだありません。</p>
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
                    {new Date(entry.createdAt).toLocaleString('ja-JP')}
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
