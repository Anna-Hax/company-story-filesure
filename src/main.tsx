import '@fontsource-variable/figtree'
import '@fontsource-variable/geist-mono'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { contours, DARK } from './road/paint'
import './styles.css'

document.documentElement.style.setProperty('--contours', contours(DARK.dim))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
