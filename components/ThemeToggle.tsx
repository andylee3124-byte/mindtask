'use client'

import React, { useEffect, useState } from 'react'
import { Moon, Sun, Monitor } from 'lucide-react'
import { useDB } from '@/lib/db'

export function ThemeToggle() {
  const { db, setTheme } = useDB()
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
    const theme = db.settings.theme
    if (theme === 'dark') {
      document.documentElement.classList.add('dark')
    } else if (theme === 'light') {
      document.documentElement.classList.remove('dark')
    } else {
      // system
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
      if (prefersDark) {
        document.documentElement.classList.add('dark')
      } else {
        document.documentElement.classList.remove('dark')
      }
    }
  }, [db.settings.theme])

  const cycle = () => {
    const themes: Array<'light' | 'dark' | 'system'> = ['light', 'dark', 'system']
    const idx = themes.indexOf(db.settings.theme)
    const next = themes[(idx + 1) % themes.length]
    setTheme(next)
  }

  if (!mounted) return null

  return (
    <button
      onClick={cycle}
      className="p-2 rounded-xl glass-card hover:opacity-80 transition-all"
      title={`Theme: ${db.settings.theme}`}
    >
      {db.settings.theme === 'light' && <Sun size={18} />}
      {db.settings.theme === 'dark' && <Moon size={18} />}
      {db.settings.theme === 'system' && <Monitor size={18} />}
    </button>
  )
}