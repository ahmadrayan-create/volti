import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { VoltiPreferencesProvider } from './contexts/VoltiPreferencesContext.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <VoltiPreferencesProvider>
      <App />
    </VoltiPreferencesProvider>
  </StrictMode>,
);
