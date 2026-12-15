import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import '@fontsource-variable/inter'
import '@fontsource-variable/fraunces/soft.css'
import { applyBrand } from './config/applyBrand'
import { readCachedBrand } from './services/shopService'

// Antes de dibujar, para que la pantalla de carga ya salga con el color de la pastelería.
applyBrand(readCachedBrand())

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
