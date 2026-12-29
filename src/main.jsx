import React, { Suspense, lazy } from 'react'
import ReactDOM from 'react-dom/client'
import './index.css'

// La tarjeta del cliente se carga aparte: no descarga el resto de la app (y abre rápido en el celular)
const App = lazy(() => import('./App.jsx'))
const Tarjeta = lazy(() => import('./pages/Tarjeta.jsx'))
const [, seccion, token] = window.location.pathname.split('/')

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Suspense fallback={null}>
      {seccion === 'tarjeta' ? <Tarjeta token={token} /> : <App />}
    </Suspense>
  </React.StrictMode>,
)
