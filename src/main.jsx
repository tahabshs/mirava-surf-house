import React from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import Root from './Root.jsx'
import { LangProvider } from './i18n/index.jsx'
createRoot(document.getElementById('root')).render(<LangProvider><Root /></LangProvider>)
