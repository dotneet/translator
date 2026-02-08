import type { RuntimeRequest, RuntimeResponse } from './types';

export async function sendRuntimeMessage<T>(
  request: RuntimeRequest
): Promise<RuntimeResponse<T>> {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(
      request,
      (response: RuntimeResponse<T> | undefined) => {
        if (chrome.runtime.lastError) {
          const errorMessage =
            chrome.runtime.lastError.message ?? 'Unknown runtime error';

          resolve({
            ok: false,
            error: errorMessage
          });
          return;
        }

        if (!response) {
          resolve({
            ok: false,
            error: 'No response from extension runtime'
          });
          return;
        }

        resolve(response);
      }
    );
  });
}
