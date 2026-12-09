import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../index.css'
import BehaviorApp from './BehaviorApp.tsx'
import './behavior.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BehaviorApp />
  </StrictMode>,
)
