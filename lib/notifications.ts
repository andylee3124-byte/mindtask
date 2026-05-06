'use client'

import { useEffect, useRef } from 'react'
import { useDB } from '@/lib/db'

// Request notification permission
export async function requestNotificationPermission(): Promise<boolean> {
  if (!('Notification' in window)) return false
  if (Notification.permission === 'granted') return true
  if (Notification.permission === 'denied') return false
  const result = await Notification.requestPermission()
  return result === 'granted'
}

// Check if notifications are supported and permitted
export function notificationsSupported(): boolean {
  return 'Notification' in window && Notification.permission === 'granted'
}

// Send a browser notification
export function sendNotification(title: string, body: string, icon?: string) {
  if (!notificationsSupported()) return
  try {
    new Notification(title, {
      body,
      icon: icon || '/favicon.ico',
      tag: 'mindtask',
    })
  } catch {
    // Notification failed, ignore
  }
}

// Hook: check upcoming tasks and send notifications
// Call this once when the app loads
export function useTaskNotifications() {
  const { db } = useDB()
  const notifiedRef = useRef<Set<string>>(new Set())

  useEffect(() => {
    // Only run if notifications are enabled
    if (!notificationsSupported()) return

    const checkAndNotify = () => {
      const now = new Date()
      const tasks = Object.values(db.tasks)

      for (const task of tasks) {
        if (task.done) continue
        if (!task.dueDate || !task.dueTime) continue

        // Unique key for this notification
        const notifyKey = `${task.id}-${task.dueDate}-${task.dueTime}`
        if (notifiedRef.current.has(notifyKey)) continue

        // Build the due date+time
        const [year, month, day] = task.dueDate.split('-').map(Number)
        const [hour, minute] = (task.dueTime || '09:00').split(':').map(Number)
        const dueDate = new Date(year, month - 1, day, hour, minute, 0)

        // Notify up to 5 minutes before/at due time
        const msUntilDue = dueDate.getTime() - now.getTime()
        const fiveMinutes = 5 * 60 * 1000

        // If due time has passed (within 5 min window) or is coming up soon
        if (msUntilDue <= fiveMinutes && msUntilDue > -fiveMinutes) {
          notifiedRef.current.add(notifyKey)

          const timeLabel = task.dueTime
          sendNotification(
            `🔔 任务到期：${task.text}`,
            `时间：${timeLabel}${task.dueEndTime ? ' - ' + task.dueEndTime : ''}`,
          )
        }
      }
    }

    // Check immediately
    checkAndNotify()
    // Then check every 60 seconds
    const interval = setInterval(checkAndNotify, 60_000)
    return () => clearInterval(interval)
  }, [db.tasks])
}
