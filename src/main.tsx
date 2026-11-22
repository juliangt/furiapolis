import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { preloadRegistry } from '@/assets-pipeline';
import App from '@/App';
import '@/index.css';

// Precarga el manifiesto de assets antes de montar React: las descargas se
// registran en DefaultLoadingManager y la pantalla de carga (useProgress)
// las refleja desde el primer frame.
preloadRegistry();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
