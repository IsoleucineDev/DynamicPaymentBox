import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import './index.css'
import App from './App.tsx'
import { registrarServiceWorkerEnProduccion } from './pwa/registrarServiceWorker'
import { SesionProvider } from './roles/SesionContexto'

registrarServiceWorkerEnProduccion(import.meta.env.PROD, registerSW)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SesionProvider>
      <App />
    </SesionProvider>
  </StrictMode>,
)
