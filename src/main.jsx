import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import { startAutoSync } from './services/syncService.js'
import './index.css'

// ---------------------------------------------------------------------------
// Automatic sign-out for disabled accounts.
// Every page calls fetch() directly, so this wraps fetch once, here. When the
// backend answers ACCOUNT_DISABLED (or ACCOUNT_NOT_FOUND) for a request to our
// API, the stored login is cleared and the user is sent to the login page.
// ---------------------------------------------------------------------------
const API_ORIGIN = 'http://localhost:5000'
const SIGN_OUT_CODES = ['ACCOUNT_DISABLED', 'ACCOUNT_NOT_FOUND']

if (!window.__spazanetFetchWrapped) {
  window.__spazanetFetchWrapped = true
  const originalFetch = window.fetch.bind(window)
  let signingOut = false

  window.fetch = async (...args) => {
    const response = await originalFetch(...args)

    if (!signingOut && (response.status === 401 || response.status === 403)) {
      const input = args[0]
      const url = typeof input === 'string' ? input : (input && input.url) || ''

      if (url.startsWith(API_ORIGIN)) {
        try {
          const body = await response.clone().json()
          if (body && SIGN_OUT_CODES.includes(body.code)) {
            signingOut = true
            localStorage.clear()
            if (window.location.pathname !== '/login') {
              window.location.assign('/login')
            } else {
              signingOut = false
            }
          }
        } catch {
          // Not JSON: nothing to do, the page handles the error as usual.
        }
      }
    }

    return response
  }
}

startAutoSync()

// NEW: saves the app's files so it can open without internet
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .catch((err) => console.error('Service worker failed:', err))
  })
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)