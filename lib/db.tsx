'use client'

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { DB, loadDB, saveDB, MindMap, Task, CalendarEvent, MindMapNode, generateId, getDefaultDB, exportDB as exportDBFunc, importDB as importDBFunc } from './types'

interface DBContextType {
  db: DB
  createMindMap: (title: string) => MindMap
  updateMindMap: (id: string, updates: Partial<MindMap>) => void
  deleteMindMap: (id: string) => void
  createTask: (text: string, sourceMindMapId?: string, sourceNodeId?: string) => Task
  updateTask: (id: string, updates: Partial<Task>) => void
  deleteTask: (id: string) => void
  toggleTask: (id: string) => void
  createEvent: (title: string, date: string, taskId?: string, startTime?: string, endTime?: string, location?: string, priority?: 'low' | 'medium' | 'high') => CalendarEvent
  updateEvent: (id: string, updates: Partial<CalendarEvent>) => void
  deleteEvent: (id: string) => void
  setTheme: (theme: 'light' | 'dark' | 'system') => void
  reloadDB: () => void
  exportDB: () => string
  importDB: (json: string) => void
}

const DBContext = createContext<DBContextType | null>(null)

export function useDB() {
  const ctx = useContext(DBContext)
  if (!ctx) throw new Error('useDB must be used within DBProvider')
  return ctx
}

export function DBProvider({ children }: { children: React.ReactNode }) {
  const [db, setDB] = useState<DB>(getDefaultDB)

  useEffect(() => {
    const loaded = loadDB()
    setDB(loaded)
  }, [])

  useEffect(() => {
    saveDB(db)
  }, [db])

  const createMindMap = useCallback((title: string): MindMap => {
    const id = generateId()
    const rootId = generateId()
    const now = new Date().toISOString()
    const rootNode: MindMapNode = {
      id: rootId,
      text: title,
      parentId: null,
      children: [],
      x: 400,
      y: 300,
      color: 'from-purple-500 to-indigo-500',
      createdAt: now,
      updatedAt: now
    }
    const mindmap: MindMap = {
      id,
      title,
      rootId,
      nodes: { [rootId]: rootNode },
      createdAt: now,
      updatedAt: now
    }
    setDB(prev => ({ ...prev, mindmaps: { ...prev.mindmaps, [id]: mindmap } }))
    return mindmap
  }, [])

  const updateMindMap = useCallback((id: string, updates: Partial<MindMap>) => {
    setDB(prev => {
      const mm = prev.mindmaps[id]
      if (!mm) return prev
      return {
        ...prev,
        mindmaps: {
          ...prev.mindmaps,
          [id]: { ...mm, ...updates, updatedAt: new Date().toISOString() }
        }
      }
    })
  }, [])

  const deleteMindMap = useCallback((id: string) => {
    setDB(prev => {
      const { [id]: _, ...rest } = prev.mindmaps
      return { ...prev, mindmaps: rest }
    })
  }, [])

  const createTask = useCallback((text: string, mindMapId?: string, sourceNodeId?: string): Task => {
    const id = generateId()
    const now = new Date().toISOString()
    const task: Task = {
      id,
      text,
      done: false,
      priority: 'medium',
      dueDate: null,
      dueTime: null,
      dueEndTime: null,
      mindMapId: mindMapId || null,
      sourceNodeId: sourceNodeId || null,
      createdAt: now,
      updatedAt: now
    }
    setDB(prev => ({ ...prev, tasks: { ...prev.tasks, [id]: task } }))
    return task
  }, [])

  const updateTask = useCallback((id: string, updates: Partial<Task>) => {
    setDB(prev => {
      const task = prev.tasks[id]
      if (!task) return prev
      return {
        ...prev,
        tasks: {
          ...prev.tasks,
          [id]: { ...task, ...updates, updatedAt: new Date().toISOString() }
        }
      }
    })
  }, [])

  const deleteTask = useCallback((id: string) => {
    setDB(prev => {
      const { [id]: _, ...rest } = prev.tasks
      return { ...prev, tasks: rest }
    })
  }, [])

  const toggleTask = useCallback((id: string) => {
    setDB(prev => {
      const task = prev.tasks[id]
      if (!task) return prev
      return {
        ...prev,
        tasks: {
          ...prev.tasks,
          [id]: { ...task, done: !task.done, updatedAt: new Date().toISOString() }
        }
      }
    })
  }, [])

  const createEvent = useCallback((title: string, date: string, taskId?: string, startTime?: string, endTime?: string, location?: string, priority?: 'low' | 'medium' | 'high'): CalendarEvent => {
    const id = generateId()
    const now = new Date().toISOString()
    const event: CalendarEvent = {
      id,
      taskId: taskId || null,
      title,
      date,
      startTime: startTime || '09:00',
      endTime: endTime || '10:00',
      location: location || '',
      priority: priority || 'medium',
      createdAt: now
    }
    setDB(prev => ({ ...prev, events: { ...prev.events, [id]: event } }))
    return event
  }, [])

  const updateEvent = useCallback((id: string, updates: Partial<CalendarEvent>) => {
    setDB(prev => {
      const ev = prev.events[id]
      if (!ev) return prev
      return {
        ...prev,
        events: { ...prev.events, [id]: { ...ev, ...updates } }
      }
    })
  }, [])

  const deleteEvent = useCallback((id: string) => {
    setDB(prev => {
      const { [id]: _, ...rest } = prev.events
      return { ...prev, events: rest }
    })
  }, [])

  const setTheme = useCallback((theme: 'light' | 'dark' | 'system') => {
    setDB(prev => ({ ...prev, settings: { ...prev.settings, theme } }))
  }, [])

  return (
    <DBContext.Provider value={{
      db,
      createMindMap, updateMindMap, deleteMindMap,
      createTask, updateTask, deleteTask, toggleTask,
      createEvent, updateEvent, deleteEvent,
      setTheme,
      reloadDB: () => setDB(loadDB()),
      exportDB: exportDBFunc,
      importDB: (json: string) => {
        importDBFunc(json)
        setDB(loadDB())
      }
    }}>
      {children}
    </DBContext.Provider>
  )
}