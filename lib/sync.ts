'use client'

import { supabase } from './supabase'
import { DB } from './types'

const SYNC_KEY = 'mindtask-sync-state'

type SyncState = {
  lastSyncedAt: string | null
  userId: string | null
}

// Get sync state from localStorage
function getSyncState(): SyncState {
  try {
    const raw = localStorage.getItem(SYNC_KEY)
    return raw ? JSON.parse(raw) : { lastSyncedAt: null, userId: null }
  } catch {
    return { lastSyncedAt: null, userId: null }
  }
}

function saveSyncState(state: SyncState) {
  localStorage.setItem(SYNC_KEY, JSON.stringify(state))
}

// Push local DB to Supabase (full overwrite per table)
export async function pushDB(db: DB, userId: string): Promise<{ error?: string }> {
  try {
    // Push mindmaps
    const mindmapRows = Object.values(db.mindmaps).map(mm => ({
      id: mm.id,
      user_id: userId,
      title: mm.title,
      root_id: mm.rootId,
      nodes: mm.nodes,
      created_at: mm.createdAt,
      updated_at: mm.updatedAt,
    }))
    const { error: mmErr } = await supabase
      .from('mindmaps')
      .upsert(mindmapRows, { onConflict: 'id' })
    if (mmErr) return { error: `mindmaps: ${mmErr.message}` }

    // Push tasks
    const taskRows = Object.values(db.tasks).map(t => ({
      id: t.id,
      user_id: userId,
      text: t.text,
      done: t.done,
      priority: t.priority,
      due_date: t.dueDate,
      due_time: t.dueTime,
      due_end_time: t.dueEndTime,
      mind_map_id: t.mindMapId,
      source_node_id: t.sourceNodeId,
      created_at: t.createdAt,
      updated_at: t.updatedAt,
    }))
    const { error: tErr } = await supabase
      .from('tasks')
      .upsert(taskRows, { onConflict: 'id' })
    if (tErr) return { error: `tasks: ${tErr.message}` }

    // Push events
    const eventRows = Object.values(db.events).map(ev => ({
      id: ev.id,
      user_id: userId,
      task_id: ev.taskId,
      title: ev.title,
      date: ev.date,
      start_time: ev.startTime,
      end_time: ev.endTime,
      location: ev.location,
      priority: ev.priority,
      color: ev.color,
      created_at: ev.createdAt,
    }))
    const { error: evErr } = await supabase
      .from('events')
      .upsert(eventRows, { onConflict: 'id' })
    if (evErr) return { error: `events: ${evErr.message}` }

    const now = new Date().toISOString()
    saveSyncState({ lastSyncedAt: now, userId })
    return {}
  } catch (e: any) {
    return { error: e.message }
  }
}

// Pull DB from Supabase
export async function pullDB(userId: string): Promise<{ db: Partial<DB>; error?: string }> {
  try {
    const [{ data: mindmaps, error: mmErr }, { data: tasks, error: tErr }, { data: events, error: evErr }] = await Promise.all([
      supabase.from('mindmaps').select('*').eq('user_id', userId),
      supabase.from('tasks').select('*').eq('user_id', userId),
      supabase.from('events').select('*').eq('user_id', userId),
    ])
    if (mmErr) return { db: {}, error: `mindmaps: ${mmErr.message}` }
    if (tErr) return { db: {}, error: `tasks: ${tErr.message}` }
    if (evErr) return { db: {}, error: `events: ${evErr.message}` }

    // Convert rows back to local format
    const mindmapsMap: Record<string, any> = {}
    for (const row of (mindmaps || [])) {
      mindmapsMap[row.id] = {
        id: row.id,
        title: row.title,
        rootId: row.root_id,
        nodes: row.nodes,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      }
    }

    const tasksMap: Record<string, any> = {}
    for (const row of (tasks || [])) {
      tasksMap[row.id] = {
        id: row.id,
        text: row.text,
        done: row.done,
        priority: row.priority,
        dueDate: row.due_date,
        dueTime: row.due_time,
        dueEndTime: row.due_end_time,
        mindMapId: row.mind_map_id,
        sourceNodeId: row.source_node_id,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      }
    }

    const eventsMap: Record<string, any> = {}
    for (const row of (events || [])) {
      eventsMap[row.id] = {
        id: row.id,
        taskId: row.task_id,
        title: row.title,
        date: row.date,
        startTime: row.start_time,
        endTime: row.end_time,
        location: row.location,
        priority: row.priority,
        color: row.color,
        createdAt: row.created_at,
      }
    }

    return {
      db: { mindmaps: mindmapsMap, tasks: tasksMap, events: eventsMap },
    }
  } catch (e: any) {
    return { db: {}, error: e.message }
  }
}

// Merge: pull remote, then merge into local (newer wins by updatedAt)
export async function mergeDB(localDB: DB, userId: string): Promise<{ mergedDB: DB; pushed: boolean; error?: string }> {
  const { db: remoteDB, error } = await pullDB(userId)
  if (error) return { mergedDB: localDB, pushed: false, error }

  const merged: DB = {
    ...localDB,
    mindmaps: { ...localDB.mindmaps },
    tasks: { ...localDB.tasks },
    events: { ...localDB.events },
  }

  // Merge mindmaps
  for (const [id, remote] of Object.entries(remoteDB.mindmaps || {})) {
    const local = merged.mindmaps[id]
    if (!local || new Date(remote.updatedAt) > new Date(local.updatedAt)) {
      merged.mindmaps[id] = remote
    }
  }

  // Merge tasks
  for (const [id, remote] of Object.entries(remoteDB.tasks || {})) {
    const local = merged.tasks[id]
    if (!local || new Date(remote.updatedAt) > new Date(local.updatedAt)) {
      merged.tasks[id] = remote
    }
  }

  // Merge events
  for (const [id, remote] of Object.entries(remoteDB.events || {})) {
    const local = merged.events[id]
    if (!local || new Date(remote.createdAt) > new Date(local.createdAt)) {
      merged.events[id] = remote
    }
  }

  // Push merged result to cloud
  const pushErr = await pushDB(merged, userId)
  return { mergedDB: merged, pushed: !pushErr, error: pushErr?.error }
}
