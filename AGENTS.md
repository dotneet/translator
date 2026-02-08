# Repository Guidelines

## Project Structure & Module Organization
- `src/background/`: service worker logic, command handling, and runtime orchestration.
- `src/content/`: content script entry and page translation pipeline (`page-translate/`).
- `src/popup/`, `src/options/`, `src/sidepanel/`: React UI surfaces, each with its own HTML entry.
- `src/shared/`: shared types, storage accessors, language/model definitions, and utilities.
- `public/`: static extension assets, including `manifest.json`, loader script, and icons.
- `dist/`: build output to load in `chrome://extensions` during local testing.

## Build, Test, and Development Commands
- `npm run dev`: starts Vite dev server for UI iteration.
- `npm run typecheck`: runs strict TypeScript checks (`tsc --noEmit`).
- `npm run build`: runs typecheck, then bundles extension files into `dist/`.
- `npm run test`: runs Vitest unit tests.
- `npm run format` / `npm run format:check`: Biome format write/check.
- `npm run lint`: Biome lint across the repository.
- `npm run prepare`: installs `lefthook` git hooks after install.

## Coding Style & Naming Conventions
- Follow `.editorconfig`: UTF-8, LF, 2-space indentation, final newline.
- Biome is the formatting/linting source of truth (`single` quotes, no trailing commas).
- Use `PascalCase` for React components (`PopupApp.tsx`, `OptionsApp.tsx`).
- Use `camelCase` for variables/functions; keep existing directory naming conventions (for example `page-translate/`).
- Put shared contracts in `src/shared/` and keep cross-module APIs typed.

## Testing Guidelines
- Framework: Vitest, with test files named `*.test.ts` and colocated near source.
- Focus tests on behavior and edge cases (queueing, retry policy, settings sanitization).
- Before pushing, run `npm run test` and `npm run typecheck`.

## Commit & Pull Request Guidelines
- Current history favors short imperative commit subjects (for example: `fix`, `update`). Keep messages concise and action-oriented.
- Keep commits scoped to one logical change.
- PR descriptions should include: purpose, impact, key files changed, and verification commands.
- For UI changes (popup/options/side panel/quick bar), include screenshots or short recordings.

## Security & Configuration Tips
- Do not commit API keys; set them through the extension options UI.
- Treat `public/manifest.json` permission updates as high-risk and call them out explicitly in PRs.
