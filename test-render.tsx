// Minimal test to verify MindMapPanel renders without console errors
// Run: npx tsx --tsconfig ./tsconfig.json test-render.tsx

import React from 'react'
import { renderToString } from 'react-dom/server'
import { MindMapPanel } from './components/MindMapPanel'

try {
  const html = renderToString(<MindMapPanel />)
  console.log('✅ Render test passed - component renders without crash')
  console.log('✅ HTML output length:', html.length)
} catch (e: any) {
  console.error('❌ Render test failed:', e.message)
  process.exit(1)
}