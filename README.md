# diipl

TypeScript + React + Vite で構成した Chrome 拡張（Manifest V3）の開発テンプレートです。

## 前提環境

- Node.js 24 以上
- npm 11 以上
- Google Chrome（最新版推奨）

## ローカルセットアップ

```bash
npm install
```

## Chrome へのインストール（開発版）

1. プロジェクトルートでビルドします。
```bash
npm run build
```
2. Chrome で `chrome://extensions` を開きます。
3. 右上の「デベロッパーモード」を有効化します。
4. 「パッケージ化されていない拡張機能を読み込む」をクリックします。
5. このリポジトリの `dist` ディレクトリを選択します。
6. 拡張カードに `diipl` が表示されればインストール完了です。

## 更新反映（開発中）

コードを変更したら、次のどちらかで反映します。

- 手動ビルド: `npm run build` 実行後、`chrome://extensions` で `diipl` の「再読み込み」
- 開発サーバー確認: `npm run dev`（UI確認用途。拡張への反映は最終的に `npm run build` + 再読み込み）

## APIキー設定（OpenAI / Anthropic / OpenRouter）

1. Chrome で `chrome://extensions` を開き、`diipl` の「詳細」を開きます。
2. 「拡張機能のオプション」を開きます（または拡張アイコン右クリック → 「オプション」）。
3. `ページ全体翻訳` セクションで以下を設定します。
   - `ページを自動翻訳する`: 自動ページ翻訳のON/OFF（デフォルトはOFF）
   - `Provider`: `OpenAI` / `Anthropic` / `OpenRouter`
   - `Model`: 利用モデル
   - `OpenAI API Key` / `Anthropic API Key` / `OpenRouter API Key`: 使用ProviderのAPIキー
   - `OpenAI reasoning effort`: `minimal / low / medium / high`
   - `翻訳スタイル指定プロンプト（任意）`: 訳文の口調・表現ルール
4. 「設定を保存」を押します。

対応モデル:
- OpenAI: `gpt-5.1`, `gpt-5.2`, `gpt-5-mini`, `gpt-5-nano`
- Anthropic: `claude-opus-4-6`, `claude-sonnet-4-5-20250929`, `claude-haiku-4-5-20251001`
- OpenRouter: `openai/gpt-4o`, `openai/gpt-5.1`, `openai/gpt-5.2`, `openai/gpt-5-mini`, `openai/gpt-5-nano`, `anthropic/claude-sonnet-4`

未設定のProviderで翻訳実行すると、APIキー設定エラーを表示します。

## 開発コマンド

```bash
npm run dev        # Vite開発サーバー
npm run typecheck  # TypeScript型チェック
npm run build      # 型チェック + 本番ビルド
```

## 使い方（MVP）

1. Webページ上でテキストを選択
2. クイックバーの `即翻訳` をクリック
3. サイドパネルで訳文確認・履歴確認
4. ページ全体翻訳はサイドパネルの `このページを翻訳` または右クリック `このページを翻訳` で開始

補足:
- 手動のページ翻訳は常に実行可能です。
- 自動ページ翻訳はオプションでONにした場合のみ動作します。

ショートカット:

- `Ctrl/Cmd + Shift + T`: 選択テキスト翻訳
- `Ctrl/Cmd + Shift + P`: ページ全体翻訳を開始

## アンインストール

`chrome://extensions` で `diipl` の「削除」をクリックしてください。

## トラブルシュート

- `dist` を選べない/読み込めない:
  - 先に `npm run build` が成功しているか確認してください。
- 変更が反映されない:
  - `npm run build` を再実行し、`chrome://extensions` で拡張を再読み込みしてください。
- サイドパネルが開かない:
  - ツールバーの拡張アイコンをクリックしてサイドパネルが開くか確認してください。
  - `chrome://extensions` の拡張詳細からエラー表示を確認してください。

## 構成

- `public/manifest.json`: 拡張マニフェスト
- `src/background/main.ts`: Service Worker
- `src/content/main.ts`: Content Script
- `src/sidepanel/*`: メインUI（翻訳/履歴）
- `src/options/*`: Options UI (React)

## 現在の実装状態

- `docs/chrome-ex.md` / `docs/page-translate.md` のMVPフローを実装
- 翻訳処理は `Vercel AI SDK` 経由で `OpenAI` / `Anthropic` を利用
- 選択翻訳・ページ全体翻訳の両方でProvider/Model設定を反映
