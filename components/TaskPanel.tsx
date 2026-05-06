'use client'

import React, { useState, useMemo, useRef, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { CheckSquare, Plus, Trash2, Calendar, Clock, ChevronDown, X, Check, Circle } from 'lucide-react'
import { useDB } from '@/lib/db'

// ---- Mobile Task Panel ----
// Key changes: bottom-sheet add form, floating + button, swipe gestures, larger touch targets

type FilterMode = 'all' | 'active' | 'done'
type SortMode = 'date' | 'priority' | 'created'

const DATE_OPTIONS = [
  { label: '今天', value: 'today' },
  { label: '明天', value: 'tomorrow' },
  { label: '后天', value: 'dayafter' },
  { label: '下周一', value: 'nextMonday' },
  { label: '本周五', value: 'thisFriday' },
  { label: '本月最后一天', value: 'monthEnd' },
  { label: '无日期', value: 'none' },
]

const TIME_OPTIONS = Array.from({ length: 24 }, (_, i) => ({
  label: String(i).padStart(2, '0') + ':00',
  value: String(i).padStart(2, '0') + ':00'
}))

const PRIORITY_OPTIONS = [
  { label: '高', value: 'high', color: 'border-red-500', fill: 'bg-red-500', textColor: 'text-red-400' },
  { label: '中', value: 'medium', color: 'border-yellow-400', fill: 'bg-yellow-400', textColor: 'text-yellow-500' },
  { label: '低', value: 'low', color: 'border-gray-400', fill: 'bg-gray-400', textColor: 'text-gray-400' },
]

function getDateValue(option: string): string | null {
  const now = new Date()
  switch (option) {
    case 'today': return now.toISOString().split('T')[0]
    case 'tomorrow': { const d = new Date(now); d.setDate(d.getDate() + 1); return d.toISOString().split('T')[0] }
    case 'dayafter': { const d = new Date(now); d.setDate(d.getDate() + 2); return d.toISOString().split('T')[0] }
    case 'nextMonday': { const d = new Date(now); const day = d.getDay(); const diff = day === 0 ? 1 : 8 - day; d.setDate(d.getDate() + diff); return d.toISOString().split('T')[0] }
    case 'thisFriday': { const d = new Date(now); const day = d.getDay(); const diff = day <= 5 ? 5 - day : 12 - day; d.setDate(d.getDate() + diff); return d.toISOString().split('T')[0] }
    case 'monthEnd': { const d = new Date(now.getFullYear(), now.getMonth() + 1, 0); return d.toISOString().split('T')[0] }
    case 'none': return null
    default: return null
  }
}

function getEndTimeValue(startTime: string): string {
  const h = parseInt(startTime.split(':')[0])
  return String(Math.min(23, h + 1)).padStart(2, '0') + ':00'
}

// ---- Bottom Sheet for Add/Edit Task ----
function TaskSheet({ task, onClose }: { task?: any; onClose: () => void }) {
  const { createTask, updateTask } = useDB()
  const [text, setText] = useState(task?.text || '')
  const [date, setDate] = useState(task?.dueDate || '')
  const [startTime, setStartTime] = useState(task?.dueTime || '09:00')
  const [endTime, setEndTime] = useState(task?.dueEndTime || '10:00')
  const [priority, setPriority] = useState(task?.priority || 'medium')

  const handleSave = () => {
    if (!text.trim()) return
    if (task) {
      updateTask(task.id, { text: text.trim(), dueDate: date || null, dueTime: startTime || null, dueEndTime: endTime || null, priority: priority as any })
    } else {
      const newTask = createTask(text.trim())
      if (newTask?.id) {
        updateTask(newTask.id, { dueDate: date || null, dueTime: startTime || null, dueEndTime: endTime || null, priority: priority as any })
      }
    }
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50" onClick={onClose}>
      <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" />
      <div className="absolute bottom-0 left-0 right-0 glass-card rounded-t-3xl shadow-2xl pb-10" onClick={e => e.stopPropagation()}>
        {/* Handle */}
        <div className="w-10 h-1 bg-[var(--border)] rounded-full mx-auto mt-3 mb-2" />
        <div className="flex items-center justify-between px-6 py-3">
          <span className="text-base font-semibold">{task ? '编辑任务' : '新建任务'}</span>
          <button onClick={onClose} className="p-1.5 rounded-xl hover:bg-white/20"><X size={18} /></button>
        </div>

        <div className="px-6 space-y-4">
          {/* Task name */}
          <input
            autoFocus
            value={text}
            onChange={e => setText(e.target.value)}
            placeholder="任务名称"
            className="w-full px-4 py-3.5 rounded-2xl glass-card text-base outline-none focus:ring-2 focus:ring-[var(--accent)]"
          />

          {/* Date row */}
          <div className="flex items-center gap-3">
            <div className="flex-1">
              <label className="text-xs text-[var(--text-secondary)] mb-1 block">日期</label>
              <select value={date} onChange={e => setDate(e.target.value)} className="w-full px-3 py-2.5 rounded-xl glass text-sm outline-none">
                {DATE_OPTIONS.map(opt => (
                  <option key={opt.value} value={opt.value === 'none' ? '' : getDateValue(opt.value) || ''}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex-1">
              <label className="text-xs text-[var(--text-secondary)] mb-1 block">开始</label>
              <select value={startTime} onChange={e => setStartTime(e.target.value)} className="w-full px-3 py-2.5 rounded-xl glass text-sm outline-none">
                {TIME_OPTIONS.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </div>
            <div className="flex-1">
              <label className="text-xs text-[var(--text-secondary)] mb-1 block">结束</label>
              <select value={endTime} onChange={e => setEndTime(e.target.value)} className="w-full px-3 py-2.5 rounded-xl glass text-sm outline-none">
                {TIME_OPTIONS.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </div>
          </div>

          {/* Priority */}
          <div>
            <label className="text-xs text-[var(--text-secondary)] mb-2 block">优先级</label>
            <div className="flex gap-2">
              {PRIORITY_OPTIONS.map(p => (
                <button
                  key={p.value}
                  onClick={() => setPriority(p.value)}
                  className={`flex-1 py-2.5 rounded-2xl text-sm font-medium border-2 transition-all ${priority === p.value ? `${p.color} bg-opacity-20 ${p.textColor}` : 'border-[var(--border)] text-[var(--text-secondary)]'}`}
                >
                  <span className={`inline-block w-2.5 h-2.5 rounded-full mr-1.5 ${p.fill}`} />
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Save button */}
          <button
            onClick={handleSave}
            disabled={!text.trim()}
            className="w-full py-3.5 rounded-2xl bg-[var(--accent)] text-white text-base font-semibold disabled:opacity-40 hover:opacity-90 transition-all"
          >
            {task ? '保存修改' : '添加任务'}
          </button>
        </div>
      </div>
    </div>
  )
}

export function TaskPanel() {
  const { db, createTask, updateTask, deleteTask, toggleTask, createEvent, updateEvent, deleteEvent } = useDB()
  const [filter, setFilter] = useState<FilterMode>('all')
  const [sort, setSort] = useState<SortMode>('date')
  const [sheetOpen, setSheetOpen] = useState(false)
  const [newTaskText, setNewTaskText] = useState('')
  const [editingTask, setEditingTask] = useState<any>(null)
  const [swipedTaskId, setSwipedTaskId] = useState<string | null>(null)

  const tasks = Object.values(db.tasks)
  const events = Object.values(db.events)

  const filteredAndSortedTasks = useMemo(() => {
    let result = [...tasks]
    if (filter === 'active') result = result.filter(t => !t.done)
    else if (filter === 'done') result = result.filter(t => t.done)
    result.sort((a, b) => {
      if (sort === 'date') {
        if (!a.dueDate && !b.dueDate) return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        if (!a.dueDate) return 1
        if (!b.dueDate) return -1
        return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime()
      }
      if (sort === 'priority') {
        const order: Record<string, number> = { high: 0, medium: 1, low: 2 }
        return order[a.priority] - order[b.priority]
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    })
    return result
  }, [tasks, filter, sort])

  const syncTaskToEvent = (taskId: string, date: string | null, startTime: string | null, endTime: string | null, priority: string) => {
    const task = db.tasks[taskId]
    if (!task) return
    const existing = events.find(ev => ev.taskId === taskId)
    if (!date || !startTime) {
      if (existing) deleteEvent(existing.id)
      return
    }
    const finalEndTime = endTime || getEndTimeValue(startTime)
    const catMap: Record<string, string> = { high: 'work', medium: 'life', low: 'other' }
    if (existing) {
      updateEvent(existing.id, { title: task.text, date, startTime, endTime: finalEndTime, location: '', priority: priority as any })
    } else {
      const ev = createEvent(task.text, date, taskId, startTime, finalEndTime, '', priority as any)
    }
  }

  const handleSetDate = (taskId: string, option: string) => {
    const date = getDateValue(option)
    const task = db.tasks[taskId]
    updateTask(taskId, { dueDate: date })
    if (task) syncTaskToEvent(taskId, date, task.dueTime, task.dueEndTime, task.priority)
  }

  const handleSetStartTime = (taskId: string, time: string) => {
    const task = db.tasks[taskId]
    const endTime = task?.dueEndTime || getEndTimeValue(time)
    updateTask(taskId, { dueTime: time, dueEndTime: endTime })
    if (task?.dueDate) syncTaskToEvent(taskId, task.dueDate, time, endTime, task.priority)
  }

  const handleSetEndTime = (taskId: string, time: string) => {
    const task = db.tasks[taskId]
    updateTask(taskId, { dueEndTime: time })
    if (task?.dueDate && task.dueTime) syncTaskToEvent(taskId, task.dueDate, task.dueTime, time, task.priority)
  }

  const handleSetPriority = (taskId: string, priority: string) => {
    const task = db.tasks[taskId]
    updateTask(taskId, { priority: priority as any })
    if (task) syncTaskToEvent(taskId, task.dueDate, task.dueTime, task.dueEndTime, priority)
  }

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return null
    const d = new Date(dateStr)
    const today = new Date(); today.setHours(0, 0, 0, 0)
    const target = new Date(dateStr); target.setHours(0, 0, 0, 0)
    const diff = target.getTime() - today.getTime()
    if (diff === 0) return '今天'
    if (diff === 86400000) return '明天'
    if (diff === 172800000) return '后天'
    if (diff === -86400000) return '昨天'
    return (d.getMonth() + 1) + '月' + d.getDate() + '日'
  }

  const todoCount = tasks.filter(t => !t.done).length

  const FILTER_TABS = [
    { id: 'all' as FilterMode, label: '全部' },
    { id: 'active' as FilterMode, label: '待完成' },
    { id: 'done' as FilterMode, label: '已完成' },
  ]

  return (
    <div className="h-full flex flex-col relative">
      {/* Top filter tabs - horizontal scrollable */}
      <div className="px-4 py-2.5 border-b border-[var(--border)]">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          {FILTER_TABS.map(tab => (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id)}
              className={`px-4 py-2 rounded-2xl text-sm font-medium whitespace-nowrap transition-all flex-shrink-0 ${
                filter === tab.id ? 'bg-[var(--accent)] text-white' : 'glass text-[var(--text-secondary)]'
              }`}
            >
              {tab.label}
              {tab.id === 'active' && todoCount > 0 && (
                <span className="ml-1.5 inline-flex items-center justify-center w-5 h-5 rounded-full bg-white/20 text-[10px]">
                  {todoCount}
                </span>
              )}
            </button>
          ))}
          <div className="flex-1" />
          {/* Sort button */}
          <button
            onClick={() => setSort(sort === 'date' ? 'priority' : sort === 'priority' ? 'created' : 'date')}
            className="px-3 py-2 rounded-2xl text-xs font-medium glass text-[var(--text-secondary)] flex-shrink-0"
          >
            排序: {sort === 'date' ? '日期' : sort === 'priority' ? '优先级' : '创建'}
          </button>
        </div>
      </div>

      {/* Task list */}
      <div className="flex-1 overflow-y-auto px-4 py-3">
        {/* Inline add input */}
        <div className="mb-4 flex items-center gap-3">
          <div className="w-5 h-5 rounded-full border-2 border-[var(--border)] flex-shrink-0 mt-0.5 opacity-40" />
          <input
            className="flex-1 px-4 py-3 rounded-2xl glass-card text-sm outline-none placeholder:text-[var(--text-secondary)]"
            placeholder="添加任务..."
            value={newTaskText}
            onChange={e => setNewTaskText(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter' && newTaskText.trim()) {
                const t = createTask(newTaskText.trim())
                setNewTaskText('')
              }
            }}
          />
        </div>
        <div className="space-y-3">
          {filteredAndSortedTasks.map(task => {
            const taskPri = PRIORITY_OPTIONS.find(p => p.value === task.priority) || PRIORITY_OPTIONS[1]
            const linkedEvent = events.find(ev => ev.taskId === task.id)

            return (
              <div
                key={task.id}
                onClick={() => setEditingTask(task)}
                className="glass-card rounded-2xl p-4 active:scale-[0.98] transition-transform"
              >
                <div className="flex items-start gap-3.5">
                  {/* Checkbox - large touch target */}
                  <button
                    onClick={(e) => { e.stopPropagation(); e.preventDefault(); toggleTask(task.id) }}
                    className={`w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 mt-0.5 transition-all ${
                      task.done
                        ? 'bg-green-500 border-green-500 text-white'
                        : 'border-[var(--text-secondary)] hover:border-[var(--accent)] bg-transparent'
                    }`}
                    style={{ borderWidth: '2px' }}
                  >
                    {task.done && <Check size={10} />}
                    {!task.done && <span className="w-1.5 h-1.5 rounded-full opacity-70" />}
                  </button>

                  <div className="flex-1 min-w-0">
                    <div className={`text-[15px] leading-snug ${task.done ? 'line-through text-[var(--text-secondary)]' : ''}`}>
                      {task.text}
                    </div>

                    {/* Meta row */}
                    <div className="flex items-center gap-2 mt-2 flex-wrap">
                      {/* Date */}
                      <span className={`inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-xl glass ${task.dueDate ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'}`}>
                        <Calendar size={10} />
                        {formatDate(task.dueDate) || '未设日期'}
                      </span>

                      {/* Time range */}
                      {(task.dueTime || task.dueEndTime) && (
                        <span className="inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-xl glass text-[var(--text-secondary)]">
                          <Clock size={10} />
                          {task.dueTime || '--'}{task.dueEndTime ? ' - ' + task.dueEndTime : ''}
                        </span>
                      )}

                      {/* Priority */}
                      <span className={`inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-xl glass ${taskPri.textColor}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${taskPri.fill}`} />
                        {taskPri.label}
                      </span>

                      {linkedEvent && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-400/80">+日历</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Swipe to delete hint area */}
                <div className={`absolute right-4 top-0 bottom-0 flex items-center opacity-0 transition-opacity ${swipedTaskId === task.id ? 'opacity-100' : ''}`}>
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      if (linkedEvent) deleteEvent(linkedEvent.id)
                      deleteTask(task.id)
                    }}
                    className="p-2 rounded-xl bg-red-500/20 text-red-400"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            )
          })}

          {filteredAndSortedTasks.length === 0 && (
            <div className="text-center py-24 text-[var(--text-secondary)]">
              <CheckSquare size={56} className="mx-auto mb-5 opacity-15" />
              <p className="text-base font-medium">
                {filter === 'all' ? '暂无任务' : filter === 'active' ? '太棒了，全部完成！' : '暂无已完成'}
              </p>
              <p className="text-sm mt-2 opacity-60">点击下方 + 添加新任务</p>
            </div>
          )}
        </div>
      </div>

      {/* Floating + button removed - using inline input instead */}
      {false && <button
        onClick={() => setSheetOpen(true)}
        className="fixed bottom-24 right-5 w-14 h-14 rounded-full bg-[var(--accent)] text-white shadow-lg flex items-center justify-center active:scale-95 transition-transform z-30"
        style={{ boxShadow: '0 4px 20px rgba(0,113,227,0.4)' }}
      >
        <Plus size={26} />
      </button>}

      {/* Bottom sheet for add */}
      {sheetOpen && <TaskSheet onClose={() => setSheetOpen(false)} />}
      {editingTask && <TaskSheet task={editingTask} onClose={() => setEditingTask(null)} />}
    </div>
  )
}