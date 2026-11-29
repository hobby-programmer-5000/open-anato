import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { installFileProtocolBridge } from './utils/fileProtocolBridge';
import './index.css';
import App from './App';

// Enables direct double-click `file:///.../docs/index.html` offline loading (no-op on http/https)
installFileProtocolBridge();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
