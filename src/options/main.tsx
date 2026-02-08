import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { OptionsApp } from './OptionsApp';
import { t } from '../shared/i18n';
import './styles.css';

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Options root element not found');
}

document.title = t('title_options');

createRoot(rootElement).render(
  <StrictMode>
    <OptionsApp />
  </StrictMode>
);
