'use client'

import { DBProvider } from '@/lib/db'
import { MainApp } from '@/components/MainApp'

export default function Home() {
  return (
    <DBProvider>
      <MainApp />
    </DBProvider>
  )
}