import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { PopupApp } from './PopupApp';
import { t } from '../shared/i18n';
import './styles.css';

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Popup root element not found');
}

document.title = t('title_popup');

createRoot(rootElement).render(
  <StrictMode>
    <PopupApp />
  </StrictMode>
);
