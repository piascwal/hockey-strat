import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import '@fontsource-variable/lexend';
import './styles/tokens.css';
import './styles/global.css';
import { initProfile } from './features/me/profile';

initProfile();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
