import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { conectarSync } from './sync/powersync'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

conectarSync().catch((error: unknown) => {
  console.error('No se pudo conectar el motor de sincronización:', error)
})
