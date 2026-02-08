import { copyTextToClipboard } from '../../shared/clipboard';

export async function copyContentText(value: string): Promise<void> {
  await copyTextToClipboard(value);
}
