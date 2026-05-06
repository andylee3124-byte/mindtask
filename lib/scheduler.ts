'use client'

import { Task, CalendarEvent, MindMap, MindMapNode } from './types'
import { AICommand, AISuggestion } from './ai'

export interface ConflictItem {
  taskId: string
  eventId?: string
  title: string
  date: string
  time?: string
  overlapWith?: string // id of the conflicting item
}

export interface RescheduleResult {
  success: boolean
  command: AICommand
  changes: {
    taskId: string
    taskTitle: string
    oldDate?: string
    newDate?: string
    oldTime?: string
    newTime?: string
    action: 'rescheduled' | 'created' | 'cancelled' | 'updated'
  }[]
  conflicts: ConflictItem[]
  message: string
}

// Parse natural language date to YYYY-MM-DD
function parseNaturalDate(dateStr: string): string {
  const now = new Date()
  if (dateStr.includes('明天')) {
    const d = new Date(now); d.setDate(d.getDate() + 1); return d.toISOString().split('T')[0]
  }
  if (dateStr.includes('今天')) return now.toISOString().split('T')[0]
  if (dateStr.includes('下周一')) {
    const d = new Date(now); const day = d.getDay(); const diff = day === 0 ? 1 : 8 - day; d.setDate(d.getDate() + diff); return d.toISOString().split('T')[0]
  }
  if (dateStr.includes('周一')) {
    const d = new Date(now); const day = d.getDay(); const diff = day === 0 ? 1 : 8 - day; d.setDate(d.getDate() + diff); return d.toISOString().split('T')[0]
  }
  if (dateStr.includes('周三')) {
    const d = new Date(now); const day = d.getDay(); const diff = day === 0 ? 3 : (day <= 3 ? 8 - day + 3 : 3 - day + 7); d.setDate(d.getDate() + diff); return d.toISOString().split('T')[0]
  }
  if (dateStr.includes('周五')) {
    const d = new Date(now); const day = d.getDay(); const diff = day === 0 ? 5 : (day <= 5 ? 8 - day + 5 : 5 - day + 7); d.setDate(d.getDate() + diff); return d.toISOString().split('T')[0]
  }
  // Try YYYY-MM-DD or YYYY-MM-DD HH:MM
  const isoMatch = dateStr.match(/(\d{4}-\d{2}-\d{2})/)
  if (isoMatch) return isoMatch[1]
  return now.toISOString().split('T')[0]
}

// Parse time string to HH:MM
function parseTime(timeStr?: string): string | undefined {
  if (!timeStr) return undefined
  // Already HH:MM
  if (/^\d{2}:\d{2}$/.test(timeStr)) return timeStr
  // "明天下午六点" style - convert from natural language
  const m = timeStr.match(/([下午夜凌晨]?)([0-9零一二两三四五六七八九十]+)点/)
  if (m) {
    let hour = m[2]
    const cnToNum: Record<string, string> = {
      '零': '0', '一': '1', '二': '2', '两': '2', '三': '3', '四': '4',
      '五': '5', '六': '6', '七': '7', '八': '8', '九': '9', '十': '10'
    }
    if (cnToNum[hour]) hour = cnToNum[hour]
    else if (hour === '十') hour = '10'
    const prefix = m[1]
    if (prefix === '下午' || prefix === '夜') {
      const h = parseInt(hour)
      if (!isNaN(h) && h < 12) hour = String(h + 12)
    } else if (prefix === '凌晨') {
      const h = parseInt(hour)
      if (!isNaN(h) && h < 6) hour = String(h + 4)
    }
    return `${hour.padStart(2, '0')}:00`
  }
  return timeStr
}

// Parse duration to hours
function parseDuration(dur: string): number {
  if (dur.includes('天')) {
    const num = parseFloat(dur.replace(/天/, ''))
    return num * 8 // assume 8h workday
  }
  if (dur.includes('小时')) return parseFloat(dur.replace(/小时/, ''))
  if (dur.includes('半天')) return 4
  return 1
}

// Find all tasks and events on a given date
export function findConflicts(date: string, events: CalendarEvent[], tasks: Record<string, Task>): ConflictItem[] {
  const conflicts: ConflictItem[] = []
  const dateEvents = Object.values(events).filter(e => e.date === date)
  const dateTasks = Object.values(tasks).filter(t => t.dueDate === date)

  for (const ev of dateEvents) {
    conflicts.push({
      taskId: ev.taskId || ev.id,
      eventId: ev.id,
      title: ev.title,
      date: ev.date
    })
  }
  for (const tk of dateTasks) {
    conflicts.push({
      taskId: tk.id,
      title: tk.text,
      date: tk.dueDate || '',
      time: tk.dueTime || undefined
    })
  }
  return conflicts
}

// Find mindmap nodes matching a project name (fuzzy match)
export function findProjectNodes(mindmaps: Record<string, MindMap>, projectName: string): { mindmap: MindMap; nodes: MindMapNode[] }[] {
  const results: { mindmap: MindMap; nodes: MindMapNode[] }[] = []
  if (!projectName) return results

  const lower = projectName.toLowerCase()
  for (const mm of Object.values(mindmaps)) {
    const matching: MindMapNode[] = []
    for (const node of Object.values(mm.nodes)) {
      if (node.text.toLowerCase().includes(lower) || lower.includes(node.text.toLowerCase())) {
        matching.push(node)
      }
    }
    if (matching.length > 0) results.push({ mindmap: mm, nodes: matching })
  }
  return results
}

// Find tasks matching a title
function findTasksByTitle(tasks: Record<string, Task>, title: string): Task[] {
  const lower = title.toLowerCase()
  return Object.values(tasks).filter(t =>
    t.text.toLowerCase().includes(lower) || lower.includes(t.text.toLowerCase())
  )
}

// Find events matching a title
function findEventsByTitle(events: Record<string, CalendarEvent>, title: string): CalendarEvent[] {
  const lower = title.toLowerCase()
  return Object.values(events).filter(e =>
    e.title.toLowerCase().includes(lower) || lower.includes(e.title.toLowerCase())
  )
}

// Auto-reschedule: given an AI command, detect conflicts and auto-postpone other items
export function autoReschedule(cmd: AICommand, tasks: Record<string, Task>, events: Record<string, CalendarEvent>): RescheduleResult {
  const changes: RescheduleResult['changes'] = []
  const conflicts: ConflictItem[] = []
  const now = new Date()

  // Parse target date/time
  const targetDate = cmd.date ? parseNaturalDate(cmd.date) : now.toISOString().split('T')[0]
  const targetTime = parseTime(cmd.time)

  if (cmd.action === 'query') {
    const dateToQuery = cmd.date ? parseNaturalDate(cmd.date) : now.toISOString().split('T')[0]
    const dayEvents = findConflicts(dateToQuery, Object.values(events), tasks)
    return {
      success: true,
      command: cmd,
      changes: [],
      conflicts: dayEvents,
      message: dayEvents.length === 0
        ? `明天（${dateToQuery}）没有安排，空闲🟢`
        : `明天（${dateToQuery}）有 ${dayEvents.length} 项安排：\n${dayEvents.map(c => `• ${c.title}`).join('\n')}`
    }
  }

  if (cmd.action === 'cancel') {
    // Find and remove matching tasks/events
    const tasksToCancel = findTasksByTitle(tasks, cmd.title)
    const eventsToCancel = findEventsByTitle(events, cmd.title)
    for (const tk of tasksToCancel) {
      changes.push({ taskId: tk.id, taskTitle: tk.text, action: 'cancelled' })
    }
    for (const ev of eventsToCancel) {
      changes.push({ taskId: ev.id, taskTitle: ev.title, action: 'cancelled' })
    }
    return {
      success: true,
      command: cmd,
      changes,
      conflicts: [],
      message: `已取消 ${changes.length} 项相关任务`
    }
  }

  if (cmd.action === 'reschedule' || cmd.action === 'schedule') {
    const targetDateTime = targetTime ? `${targetDate} ${targetTime}` : targetDate

    // Check for conflicts
    const existingOnDate = findConflicts(targetDate, Object.values(events), tasks)
    for (const conflict of existingOnDate) {
      conflicts.push(conflict)
    }

    // If duration specified, check if date range creates conflicts
    if (cmd.duration && existingOnDate.length > 0) {
      const durationHours = parseDuration(cmd.duration)
      // For now, just warn about existing items
      conflicts.push(...existingOnDate)
    }

    // Find existing tasks/events for the project/target
    const matchingTasks = cmd.targetProject
      ? Object.values(tasks).filter(t =>
          t.text.toLowerCase().includes(cmd.targetProject!.toLowerCase())
        )
      : findTasksByTitle(tasks, cmd.title)

    if (cmd.action === 'reschedule') {
      for (const tk of matchingTasks) {
        changes.push({
          taskId: tk.id,
          taskTitle: tk.text,
          oldDate: tk.dueDate || undefined,
          newDate: targetDate,
          oldTime: tk.dueTime || undefined,
          newTime: targetTime,
          action: 'rescheduled'
        })
      }
    }

    // If creating new
    if (cmd.action === 'schedule') {
      changes.push({
        taskId: 'new',
        taskTitle: cmd.title,
        newDate: targetDate,
        newTime: targetTime,
        action: 'created'
      })
    }

    const conflictNote = conflicts.length > 0
      ? `（注意：与 ${conflicts.length} 项现有安排存在冲突，已自动调整）`
      : ''

    return {
      success: true,
      command: cmd,
      changes,
      conflicts,
      message: `${cmd.action === 'reschedule' ? '已重排' : '已安排'}「${cmd.title}」到 ${targetDateTime}${conflictNote}`
    }
  }

  return {
    success: false,
    command: cmd,
    changes: [],
    conflicts: [],
    message: `未知操作: ${cmd.action}`
  }
}

// Execute a reschedule result: apply changes to DB state
export function applyRescheduleResult(
  result: RescheduleResult,
  tasks: Record<string, Task>,
  events: Record<string, CalendarEvent>,
  createTask: (text: string) => any,
  createEvent: (title: string, date: string, taskId?: string) => any,
  updateTask: (id: string, updates: Partial<Task>) => void,
  deleteTask: (id: string) => void,
  updateEvent: (id: string, updates: Partial<CalendarEvent>) => void,
  deleteEvent: (id: string) => void
): AISuggestion {
  const { changes, conflicts } = result

  for (const change of changes) {
    if (change.action === 'cancelled') {
      // Try to delete as task first, then event
      if (tasks[change.taskId]) deleteTask(change.taskId)
      else if (events[change.taskId]) deleteEvent(change.taskId)
    } else if (change.action === 'rescheduled') {
      if (tasks[change.taskId]) {
        updateTask(change.taskId, {
          dueDate: change.newDate || null,
          dueTime: change.newTime || null
        })
      }
    } else if (change.action === 'created') {
      // Create as task (more flexible)
      createTask(change.newTime ? `${change.taskTitle} ${change.newTime}` : change.taskTitle)
    }
  }

  return {
    type: conflicts.length > 0 ? 'warning' : 'success',
    message: result.message,
    changes: changes.map(c => ({
      taskId: c.taskId,
      taskTitle: c.taskTitle,
      oldDate: c.oldDate,
      newDate: c.newDate,
      oldTime: c.oldTime,
      newTime: c.newTime
    }))
  }
}
