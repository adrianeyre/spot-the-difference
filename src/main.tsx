import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { applyTokens } from './design/tokens';
import './styles/global.css';
import { App } from './App';

applyTokens();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
