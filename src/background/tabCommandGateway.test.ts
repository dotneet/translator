import { describe, expect, it, vi } from 'vitest';
import { t } from '../shared/i18n';
import {
  createTabCommandGateway,
  isRetryableSendMessageError,
  normalizeContentScriptInjectionError
} from './tabCommandGateway';

describe('tabCommandGateway', () => {
  it('returns unsupported error for non-http urls', async () => {
    const sendTabMessage = vi.fn();
    const injectContentScript = vi.fn();

    const gateway = createTabCommandGateway({
      getTabById: vi.fn(
        async () =>
          ({
            url: 'chrome://extensions/'
          }) as chrome.tabs.Tab
      ),
      sendTabMessage,
      injectContentScript,
      wait: vi.fn(async () => undefined)
    });

    const result = await gateway.sendPageTranslateCommand(1, 'start');

    expect(result.ok).toBe(false);
    expect(result.error).toBe(t('tab_error_unsupported_url'));
    expect(sendTabMessage).not.toHaveBeenCalled();
    expect(injectContentScript).not.toHaveBeenCalled();
  });

  it('injects and retries after retryable sendMessage error', async () => {
    const sendTabMessage = vi
      .fn()
      .mockRejectedValueOnce(
        new Error(
          'Could not establish connection. Receiving end does not exist.'
        )
      )
      .mockRejectedValueOnce(
        new Error('Message port closed before a response was received.')
      )
      .mockResolvedValueOnce(undefined);

    const injectContentScript = vi.fn(async () => undefined);

    const gateway = createTabCommandGateway({
      getTabById: vi.fn(
        async () =>
          ({
            url: 'https://example.com'
          }) as chrome.tabs.Tab
      ),
      sendTabMessage,
      injectContentScript,
      wait: vi.fn(async () => undefined)
    });

    const result = await gateway.sendPageTranslateCommand(1, 'start');

    expect(result.ok).toBe(true);
    expect(injectContentScript).toHaveBeenCalledTimes(1);
    expect(sendTabMessage).toHaveBeenCalledTimes(3);
  });

  it('normalizes known content script injection errors', () => {
    expect(
      normalizeContentScriptInjectionError(
        'Cannot access contents of the page. Extension manifest must request permission'
      )
    ).toBe(t('tab_error_injection_permission'));

    expect(
      normalizeContentScriptInjectionError(
        'extensions gallery cannot be scripted'
      )
    ).toBe(t('tab_error_injection_restricted'));
  });

  it('detects retryable sendMessage errors', () => {
    expect(
      isRetryableSendMessageError(
        'Could not establish connection. Receiving end does not exist.'
      )
    ).toBe(true);
    expect(isRetryableSendMessageError('something else')).toBe(false);
  });
});
