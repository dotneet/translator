import { APP_THEME } from '../../shared/appTheme';

const TOAST_ID = 'diipl-toast-root';

export class ToastView {
  private hideTimer: number | null = null;

  show(message: string): void {
    const toast = this.ensureToast();

    toast.textContent = message;
    toast.style.opacity = '1';

    if (this.hideTimer) {
      window.clearTimeout(this.hideTimer);
    }

    this.hideTimer = window.setTimeout(() => {
      const target = document.getElementById(TOAST_ID);
      if (target) {
        target.style.opacity = '0';
      }
    }, 1500);
  }

  private ensureToast(): HTMLElement {
    let toast = document.getElementById(TOAST_ID);
    if (!toast) {
      toast = document.createElement('div');
      toast.id = TOAST_ID;
      toast.dataset.diiplIgnore = 'true';
      toast.setAttribute('translate', 'no');
      toast.style.position = 'fixed';
      toast.style.bottom = '16px';
      toast.style.right = '16px';
      toast.style.zIndex = '2147483647';
      toast.style.background = 'rgba(47, 61, 115, 0.95)';
      toast.style.color = APP_THEME.cloud;
      toast.style.border = '1px solid rgba(249, 230, 54, 0.38)';
      toast.style.padding = '10px 14px';
      toast.style.borderRadius = '12px';
      toast.style.fontSize = '12px';
      toast.style.fontWeight = '600';
      toast.style.boxShadow = '0 10px 26px rgba(47, 61, 115, 0.35)';
      toast.style.opacity = '0';
      toast.style.pointerEvents = 'none';
      toast.style.transition = 'opacity 140ms ease';
      document.documentElement.appendChild(toast);
    }

    return toast;
  }
}
