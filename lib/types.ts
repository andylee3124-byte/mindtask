// Core data types for MindTask Calendar

export interface MindMapNode {
  id: string
  text: string
  parentId: string | null
  children: string[]  // child node IDs
  x?: number  // position
  y?: number
  collapsed?: boolean
  color?: string
  createdAt: string
  updatedAt: string
}

export interface MindMap {
  id: string
  title: string
  rootId: string
  nodes: Record<string, MindMapNode>
  createdAt: string
  updatedAt: string
}

export interface Task {
  id: string
  text: string
  done: boolean
  priority: 'low' | 'medium' | 'high'
  dueDate: string | null  // ISO date string YYYY-MM-DD
  dueTime: string | null  // HH:MM format (start time)
  dueEndTime: string | null  // HH:MM format (end time)
  mindMapId: string | null  // source mindmap if converted
  sourceNodeId: string | null  // source node id if converted
  createdAt: string
  updatedAt: string
}

export interface CalendarEvent {
  id: string
  taskId: string | null  // linked task
  title: string
  date: string  // ISO date string YYYY-MM-DD
  startTime: string  // HH:MM
  endTime: string    // HH:MM
  location: string  // location text
  priority: 'low' | 'medium' | 'high'
  color?: string
  createdAt: string
}

// Database operations
export interface DB {
  mindmaps: Record<string, MindMap>
  tasks: Record<string, Task>
  events: Record<string, CalendarEvent>
  settings: {
    theme: 'light' | 'dark' | 'system'
  }
}

const DB_KEY = 'mindtask-calendar-db'

export function loadDB(): DB {
  if (typeof window === 'undefined') {
    return getDefaultDB()
  }
  try {
    const raw = localStorage.getItem(DB_KEY)
    if (!raw) return getDefaultDB()
    return JSON.parse(raw)
  } catch {
    return getDefaultDB()
  }
}

export function saveDB(db: DB): void {
  if (typeof window === 'undefined') return
  localStorage.setItem(DB_KEY, JSON.stringify(db))
}

export function getDefaultDB(): DB {
  return {
    mindmaps: {},
    tasks: {},
    events: {},
    settings: { theme: 'system' }
  }
}

export function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
}