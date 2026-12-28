import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineNotice } from './components/OfflineNotice';
import './index.css';

import { installImageFallback } from './services/imageFallback';
import { dropOldTougliCopies } from './services/tougli';

installImageFallback();
dropOldTougliCopies();
ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary fullScreen>
      <App />
      <OfflineNotice />
    </ErrorBoundary>
  </React.StrictMode>
);
