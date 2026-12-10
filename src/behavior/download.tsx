import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../index.css'
import './behavior.css'
import { COPY } from './copy.ts'

const app = `${import.meta.env.BASE_URL}behavior.html`

function DownloadPage() {
  return (
    <main className="app">
      <p className="brand">{COPY.brand}</p>
      <h1>{COPY.download.title}</h1>
      <p>{COPY.download.lead}</p>
      <section className="card">
        <p>{COPY.download.privacy}</p>
      </section>
      <a className="primary wide" href={app}>{COPY.download.start}</a>
      <p className="hint">{COPY.download.pack}</p>
      <section className="card">
        <h2>{COPY.download.iconTitle}</h2>
        <p className="hint">{COPY.download.iconWhy}</p>
        <ol>
          {COPY.download.steps.map((step) => <li key={step}>{step}</li>)}
        </ol>
      </section>
    </main>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <DownloadPage />
  </StrictMode>,
)
