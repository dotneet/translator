# Wild Rabbit (diipl)

`Wild Rabbit` は、選択テキスト翻訳とページ全体翻訳を提供する Chrome 拡張（Manifest V3）です。  
TypeScript + React + Vite で構成され、翻訳処理は Vercel AI SDK 経由で `OpenAI` / `Anthropic` / `OpenRouter` を利用します。

## 主な機能

- 選択テキスト翻訳
  - Webページでテキストを選択するとクイックバーを表示
  - `即翻訳` / `コピー` / `パネルで開く` を実行可能
- 入力テキスト翻訳
  - サイドパネルまたはポップアップから任意テキストを翻訳
  - 翻訳元言語は `自動判定` または明示指定
- ページ全体翻訳
  - サイドパネル・ポップアップ・右クリックメニュー・ショートカットから開始
  - 進捗バーで `一時停止` / `再開` / `原文表示切替` / `再翻訳` / `閉じる` を操作可能
  - 動的に追加されたテキスト（DOM更新）も追従翻訳
- 履歴管理
  - 翻訳履歴を `chrome.storage.local` に保存（最大 50 件）
  - 履歴タブから再表示、全件クリアに対応
- 設定画面
  - Provider / Model / API Key / 翻訳スタイル / 自動ページ翻訳ルールを設定

## 前提環境

- Node.js `>= 24`
- npm（Node.js に同梱）
- Google Chrome（最新版推奨）

## セットアップ

```bash
npm install
```

`npm install` 後、`prepare` スクリプトで `lefthook install` が実行され、`pre-commit` hook が自動セットアップされます。

## 開発コマンド

```bash
npm run dev        # Vite 開発サーバー（UI確認用途）
npm run typecheck  # TypeScript 型チェック
npm run build      # 型チェック + 拡張ビルド（dist 出力）
npm run format      # Biome で全体整形
npm run format:check # Biome で整形差分チェック
npm run lint:staged  # staged ファイルのみ Biome lint（hook用）
npm run lint        # Biome lint（手動確認用途）
npm run test        # Vitest 実行
```

## コード品質運用（段階導入）

- Phase 1（完了）
  - `pre-commit` で `Biome formatter` を強制
  - `stage_fixed: true` により自動修正後の差分を再ステージ
- Phase 2（完了）
  - 既存 lint 違反を解消
  - `pre-commit` で staged ファイルに `Biome lint` を追加
  - formatter + lint の二段チェックでコミット前検証

## Chrome への読み込み（開発版）

1. プロジェクトルートでビルドします。
```bash
npm run build
```
2. Chrome で `chrome://extensions` を開きます。
3. 右上の「デベロッパーモード」を有効化します。
4. 「パッケージ化されていない拡張機能を読み込む」をクリックします。
5. このリポジトリの `dist` ディレクトリを選択します。
6. 拡張カードに `Wild Rabbit` が表示されれば完了です。

コード変更後は `npm run build` を再実行し、`chrome://extensions` で拡張を再読み込みしてください。

## 設定項目（Options）

`chrome://extensions` -> `Wild Rabbit` の「拡張機能のオプション」から設定します。

- 翻訳エンジン（全機能共通）
  - Provider: `OpenAI` / `Anthropic` / `OpenRouter`
  - Model: Providerごとのモデルを選択
  - API Key: 各Providerのキーを保存
  - OpenAI reasoning effort: `minimal` / `low` / `medium` / `high`
  - 翻訳スタイル指定プロンプト（任意）
- ページ翻訳の自動化
  - `ページを自動翻訳する` の ON/OFF（デフォルト OFF）
  - 自動翻訳するページ言語（1行1件、例: `en`）
  - 自動翻訳しないサイト（host単位）
  - ページ翻訳先言語
- 履歴と保存ポリシー
  - 履歴保存 ON/OFF
  - 履歴を保存しないドメイン（完全一致またはサブドメイン一致）

## モデル一覧（2026-02-08 時点の実装）

- OpenAI: `gpt-5.1`, `gpt-5.2`, `gpt-5-mini`, `gpt-5-nano`
- Anthropic: `claude-opus-4-6`, `claude-sonnet-4-5-20250929`, `claude-haiku-4-5-20251001`
- OpenRouter 固定モデル:
  - `openai/gpt-oss-120b:nitro`
  - `openai/gpt-oss-20b:nitro`
  - `x-ai/grok-4.1-fast`
  - `google/gemini-3-flash-preview`
- OpenRouter 追加モデル:
  - Options 画面で改行区切り入力すると選択肢へ追加可能

## 対応言語

`ja`, `en`, `zh`, `ko`, `es`, `fr`, `de`, `it`, `pt`, `ru`, `ar`, `hi`  
翻訳先・翻訳元ともに `auto`（ブラウザ設定/入力文判定）を選択できます。

## UI 国際化（i18n）

- UI 文言は Chrome 拡張標準の `chrome.i18n` を使用します。
- メッセージカタログは `public/_locales/en/messages.json` と `public/_locales/ja/messages.json` を利用します。
- 未対応 UI ロケール（例: `fr-FR`）は `default_locale: "en"` により英語へフォールバックします。
- キー命名は `snake_case` を使用し、動的文言は `$1`, `$2` のプレースホルダで管理します。

## 操作ショートカットとメニュー

- キーボードショートカット
  - `Ctrl/Cmd + Shift + T`: 選択テキスト翻訳
  - `Ctrl/Cmd + Shift + P`: ページ全体翻訳
- 右クリックメニュー
  - 選択時: `Wild Rabbitで翻訳する`
  - ページ上: `このページを翻訳`

## デフォルト設定

- 選択翻訳先: `ja`
- 履歴保存: `ON`
- 自動ページ翻訳: `OFF`
- 自動ページ翻訳対象言語: `en`
- ページ翻訳先: `ja`
- 既定Provider: `OpenAI`
- 既定モデル
  - OpenAI: `gpt-5.1`
  - Anthropic: `claude-sonnet-4-5-20250929`
  - OpenRouter: `openai/gpt-oss-120b:nitro`

## 注意事項

- APIキーは `chrome.storage.local` に保存されます。
- ページ全体翻訳コマンドは `http/https` ページのみ対象です。`chrome://` などの制限ページでは実行できません。
- APIキー未設定や無効キー時は、Providerごとにエラーメッセージを表示します。

## ディレクトリ構成

- `public/manifest.json`: 拡張マニフェスト
- `public/content-loader.js`: content module ローダー
- `src/background/main.ts`: service worker / command / runtime message 制御
- `src/background/providerTranslator.ts`: Provider 経由翻訳実行
- `src/content/main.ts`: 選択クイックバーとページ内UI制御
- `src/content/pageTranslate.ts`: ページ全体翻訳コントローラ
- `src/sidepanel/*`: サイドパネル UI（翻訳 / 履歴）
- `src/popup/*`: ポップアップ UI
- `src/options/*`: 設定 UI
- `src/shared/*`: 型・ストレージ・言語判定・モデル定義

## トラブルシュート

- `dist` を読み込めない
  - `npm run build` が成功しているか確認してください。
- 翻訳が開始できない
  - Options で Provider と API Key が正しいか確認してください。
  - `chrome://extensions` で拡張を再読み込みして再試行してください。
- ページ翻訳が一部ページで失敗する
  - `chrome://` などの Chrome 制限ページは対象外です。
- Git hook が動かない
  - `npm run prepare` を実行して `lefthook` を再インストールしてください。
