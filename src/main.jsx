import React, { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';

const PalettePreview = import.meta.env.DEV ? lazy(() => import('./PalettePreview.jsx')) : null;

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
    {PalettePreview && <Suspense fallback={null}><PalettePreview /></Suspense>}
  </React.StrictMode>,
);
