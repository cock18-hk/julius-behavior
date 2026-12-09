import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import ExamApp from './ExamApp.tsx'
import './exam.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ExamApp />
  </StrictMode>,
)
