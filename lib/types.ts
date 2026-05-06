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
  side?: 'left' | 'right'  // layout direction: 'left' means grows left, 'right' means grows right. Undefined means right by default.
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
const CURRENT_SCHEMA_VERSION = '1.0'

export interface DB {
  _schemaVersion: string
  mindmaps: Record<string, MindMap>
  tasks: Record<string, Task>
  events: Record<string, CalendarEvent>
  settings: {
    theme: 'light' | 'dark' | 'system'
  }
}

const DB_KEY = 'mindtask-calendar-db'

function migrateDB(raw: any): DB {
  // Handle legacy data (no schema version)
  if (!raw._schemaVersion) {
    // Legacy data — add schema version and return
    return {
      _schemaVersion: CURRENT_SCHEMA_VERSION,
      mindmaps: raw.mindmaps || {},
      tasks: raw.tasks || {},
      events: raw.events || {},
      settings: raw.settings || { theme: 'system' },
    }
  }
  // Future: handle version upgrades here
  // if (raw._schemaVersion < '1.1') { ... }
  return raw
}

export function loadDB(): DB {
  if (typeof window === 'undefined') {
    return getDefaultDB()
  }
  try {
    const raw = localStorage.getItem(DB_KEY)
    if (!raw) return getDefaultDB()
    const parsed = JSON.parse(raw)
    return migrateDB(parsed)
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
    _schemaVersion: CURRENT_SCHEMA_VERSION,
    mindmaps: {},
    tasks: {},
    events: {},
    settings: { theme: 'system' }
  }
}

export function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
}

export function exportDB(): string {
  const raw = localStorage.getItem(DB_KEY)
  if (!raw) return JSON.stringify(getDefaultDB())
  return raw
}

export function importDB(jsonStr: string): DB {
  try {
    const data = JSON.parse(jsonStr)
    const migrated = migrateDB(data)
    localStorage.setItem(DB_KEY, JSON.stringify(migrated))
    return migrated
  } catch {
    throw new Error('无效的备份文件')
  }
}

// Removed duplicate CURRENT_SCHEMA_VERSION
