import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { SidePanelApp } from './SidePanelApp';
import { t } from '../shared/i18n';
import './styles.css';

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Side panel root element not found');
}

document.title = t('title_sidepanel');

createRoot(rootElement).render(
  <StrictMode>
    <SidePanelApp />
  </StrictMode>
);
