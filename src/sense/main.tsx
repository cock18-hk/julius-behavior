import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../index.css'
import '../behavior/behavior.css'
import SenseApp from './SenseApp.tsx'
import './sense.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SenseApp />
  </StrictMode>,
)
