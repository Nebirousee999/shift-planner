import { StrictMode } from 'react'
import { hydrateRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

const container = document.getElementById('root')!;
if (container.hasChildNodes()) {
  hydrateRoot(container, <StrictMode><App /></StrictMode>);
} else {
  // fallback для dev-режима и случаев без пререндера
  import('react-dom/client').then(({ createRoot }) => {
    createRoot(container).render(<StrictMode><App /></StrictMode>);
  });
}
