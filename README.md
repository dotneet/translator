# Wild Rabbit (diipl)

`Wild Rabbit` is a Chrome extension (Manifest V3) that provides selected-text translation and full-page translation.  
It is built with TypeScript + React + Vite, and translation requests are handled through the Vercel AI SDK using `OpenAI`, `Anthropic`, and `OpenRouter`.

## Key Features

- Selected text translation
  - Shows a quick bar when you select text on a webpage
  - Supports `Instant Translate`, `Copy`, and `Open in Panel`
- Input text translation
  - Translate arbitrary text from the side panel or popup
  - Source language can be `auto` detection or explicitly selected
- Full-page translation
  - Start from the side panel, popup, context menu, or keyboard shortcut
  - Control `Pause`, `Resume`, `Toggle Original`, `Retranslate`, and `Close` from the progress bar
  - Follows and translates dynamically added text (DOM updates)
- History management
  - Stores translation history in `chrome.storage.local` (up to 50 items)
  - Reopen entries and clear all history from the History tab
- Options page
  - Configure Provider / Model / API Key / Translation style / Auto page translation rules

## Prerequisites

- Node.js `>= 24`
- npm (bundled with Node.js)
- Google Chrome (latest recommended)

## Setup

```bash
npm install
```

After `npm install`, the `prepare` script runs `lefthook install` and automatically sets up the `pre-commit` hook.

## Development Commands

```bash
npm run dev          # Vite dev server (for UI iteration)
npm run typecheck    # TypeScript type check
npm run build        # Type check + extension build (outputs to dist)
npm run format       # Format all files with Biome
npm run format:check # Check formatting differences with Biome
npm run lint:staged  # Biome lint for staged files only (for hooks)
npm run lint         # Biome lint (manual checks)
npm run test         # Run Vitest
```

## Code Quality Workflow (Phased Rollout)

- Phase 1 (completed)
  - Enforce `Biome formatter` in `pre-commit`
  - `stage_fixed: true` restages files after auto-fix
- Phase 2 (completed)
  - Resolved existing lint violations
  - Added `Biome lint` for staged files in `pre-commit`
  - Commit-time validation with formatter + lint checks

## Load into Chrome (Development Build)

1. Build the extension in the project root.
```bash
npm run build
```
2. Open `chrome://extensions` in Chrome.
3. Enable Developer mode in the top-right corner.
4. Click "Load unpacked".
5. Select the `dist` directory of this repository.
6. Confirm that `Wild Rabbit` appears in the extension list.

After code changes, rerun `npm run build` and reload the extension from `chrome://extensions`.

## Options

Open `chrome://extensions` -> `Wild Rabbit` -> "Extension options".

- Translation engine (shared by all features)
  - Provider: `OpenAI` / `Anthropic` / `OpenRouter`
  - Model: Select a model per provider
  - API Key: Save each provider key
  - OpenAI reasoning effort: `minimal` / `low` / `medium` / `high`
  - Translation style prompt (optional)
- Full-page translation automation
  - Toggle `Auto-translate pages` ON/OFF (default: OFF)
  - Languages to auto-translate (one per line, for example `en`)
  - Sites to exclude from auto-translation (host-based)
  - Target language for page translation
- History and storage policy
  - History save ON/OFF
  - Domains excluded from history (exact match or subdomain match)

## Model List (Implementation as of 2026-02-08)

- OpenAI: `gpt-5.1`, `gpt-5.2`, `gpt-5-mini`, `gpt-5-nano`
- Anthropic: `claude-opus-4-6`, `claude-sonnet-4-5-20250929`, `claude-haiku-4-5-20251001`
- OpenRouter fixed models:
  - `openai/gpt-oss-120b:nitro`
  - `openai/gpt-oss-20b:nitro`
  - `x-ai/grok-4.1-fast`
  - `google/gemini-3-flash-preview`
- OpenRouter additional models:
  - Add newline-separated model IDs in the Options page to include them in the selectable list

## Supported Languages

`ja`, `en`, `zh`, `ko`, `es`, `fr`, `de`, `it`, `pt`, `ru`, `ar`, `hi`  
You can choose `auto` for both source and target languages (browser/input-based detection).

## UI Internationalization (i18n)

- UI strings use Chrome extension standard `chrome.i18n`.
- Message catalogs are `public/_locales/en/messages.json` and `public/_locales/ja/messages.json`.
- Unsupported UI locales (for example `fr-FR`) fall back to English via `default_locale: "en"`.
- Keys use `snake_case`, and dynamic strings use `$1`, `$2` placeholders.

## Shortcuts and Menus

- Keyboard shortcuts
  - `Ctrl/Cmd + Shift + T`: Translate selected text
  - `Ctrl/Cmd + Shift + P`: Translate full page
- Context menu
  - On selected text: `Translate with Wild Rabbit`
  - On page: `Translate this page`

## Default Settings

- Selected text target language: `ja`
- Save history: `ON`
- Auto page translation: `OFF`
- Auto page source languages: `en`
- Full-page target language: `ja`
- Default provider: `OpenAI`
- Default models
  - OpenAI: `gpt-5.1`
  - Anthropic: `claude-sonnet-4-5-20250929`
  - OpenRouter: `openai/gpt-oss-120b:nitro`

## Notes

- API keys are stored in `chrome.storage.local`.
- The full-page translation command works only on `http/https` pages. Restricted pages such as `chrome://` are unsupported.
- If an API key is missing or invalid, provider-specific error messages are shown.

## Directory Structure

- `public/manifest.json`: Extension manifest
- `public/content-loader.js`: Content module loader
- `src/background/main.ts`: Service worker / command / runtime message control
- `src/background/providerTranslator.ts`: Provider-based translation execution
- `src/content/main.ts`: Selection quick bar and in-page UI control
- `src/content/pageTranslate.ts`: Full-page translation controller
- `src/sidepanel/*`: Side panel UI (translation / history)
- `src/popup/*`: Popup UI
- `src/options/*`: Options UI
- `src/shared/*`: Types, storage, language detection, model definitions

## Troubleshooting

- Cannot load `dist`
  - Verify that `npm run build` completed successfully.
- Translation does not start
  - Verify Provider and API Key in Options.
  - Reload the extension in `chrome://extensions` and try again.
- Full-page translation fails on some pages
  - Chrome restricted pages such as `chrome://` are outside the supported scope.
- Git hook does not run
  - Run `npm run prepare` to reinstall `lefthook`.
