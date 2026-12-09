import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import '../index.css'
import BehaviorApp from './BehaviorApp.tsx'
import './behavior.css'

registerSW({
  immediate: true,
  onNeedRefresh() {
    window.location.reload()
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BehaviorApp />
  </StrictMode>,
)
