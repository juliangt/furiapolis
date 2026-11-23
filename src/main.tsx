import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { preloadRegistry } from '@/assets-pipeline';
import { attachAudio } from '@/core/audio';
import App from '@/App';
import '@/index.css';

// Precarga el manifiesto de assets antes de montar React: las descargas se
// registran en DefaultLoadingManager y la pantalla de carga (useProgress)
// las reflejan desde el primer frame.
preloadRegistry();

// Audio (SPEC 12 §1): the AudioContext is created lazily on the first user
// gesture; attaching here only registers listeners and event-bus hooks.
attachAudio(window);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
