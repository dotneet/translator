import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { SidePanelApp } from './SidePanelApp';
import './styles.css';

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Side panel root element not found');
}

createRoot(rootElement).render(
  <StrictMode>
    <SidePanelApp />
  </StrictMode>
);
