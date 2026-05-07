'use client'

import React, { useState, useRef } from 'react'
import { ChevronLeft, ChevronRight, Trash2, Calendar, LayoutGrid, List, MapPin, Clock, ChevronDown, ChevronUp, Copy, Edit3, X } from 'lucide-react'
import { useDB } from '@/lib/db'

type ViewMode = 'month' | 'week' | 'day'

const CATEGORIES = [
  { label: '工作', value: 'work', bg: 'bg-blue-500/90', text: 'text-blue-100', accent: '#3b82f6' },
  { label: '生活', value: 'life', bg: 'bg-emerald-500/90', text: 'text-emerald-100', accent: '#10b981' },
  { label: '其他', value: 'other', bg: 'bg-purple-500/90', text: 'text-purple-100', accent: '#8b5cf6' },
]

const PRIORITY_CONFIG = {
  high: { label: '高', dot: 'bg-red-500', bar: '#ef4444', textColor: 'text-red-400' },
  medium: { label: '中', dot: 'bg-yellow-400', bar: '#facc15', textColor: 'text-yellow-500' },
  low: { label: '低', dot: 'bg-gray-400', bar: '#9ca3af', textColor: 'text-gray-400' },
}

const TIME_OPTIONS = Array.from({ length: 24 }, (_, i) => `${String(i).padStart(2, '0')}:00`)

function getCategoryColor(color?: string) {
  return CATEGORIES.find(c => c.value === color) || CATEGORIES[0]
}

function getPriorityConfig(p?: string) {
  return PRIORITY_CONFIG[p as keyof typeof PRIORITY_CONFIG] || PRIORITY_CONFIG.medium
}

function getEventPosition(ev: { startTime?: string; endTime?: string; title: string }) {
  let startH = 9, endH = 10
  if (ev.startTime && ev.endTime) {
    startH = parseInt(ev.startTime.split(':')[0])
    endH = parseInt(ev.endTime.split(':')[0])
  } else {
    const match = ev.title.match(/^([^\s]+(?:\s[^\s]+)*)\s+(\d+):(\d+)-(\d+):(\d+)/)
    if (match) { startH = parseInt(match[2]); endH = parseInt(match[4]) }
  }
  return { hour: startH, durH: Math.max(1, endH - startH) }
}

type EventData = {
  id: string; title: string; date: string; color?: string;
  startTime?: string; endTime?: string; location?: string;
  priority?: 'low' | 'medium' | 'high';
}

type Props = {
  activeView: ViewMode
  onViewChange: (v: ViewMode) => void
}

export function CalendarPanel({ activeView: viewMode, onViewChange }: Props) {
  const { db, createEvent, createTask, updateTask, updateEvent, deleteEvent } = useDB()
  const [currentDate, setCurrentDate] = useState(new Date())
  const [selectedDate, setSelectedDate] = useState<string | null>(null)
  const [expandedEventId, setExpandedEventId] = useState<string | null>(null)
  const [dragCreate, setDragCreate] = useState<{ date: string; startY: number; endY: number } | null>(null)
  const [dragResize, setDragResize] = useState<{ evId: string; date: string; edge: 'top' | 'bottom'; startY: number } | null>(null)
  const [dragMove, setDragMove] = useState<{ evId: string; date: string; startTime: string; endTime: string; startY: number; offsetY: number } | null>(null)
  const [contextMenu, setContextMenu] = useState<{ evId: string; x: number; y: number } | null>(null)
  const [editingEvent, setEditingEvent] = useState<{ ev: EventData } | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editDate, setEditDate] = useState('')
  const [editStartTime, setEditStartTime] = useState('09:00')
  const [editEndTime, setEditEndTime] = useState('10:00')
  const [editColor, setEditColor] = useState('work')
  const [editPriority, setEditPriority] = useState<'low' | 'medium' | 'high'>('medium')
  const [newEventDraft, setNewEventDraft] = useState<{ date: string; startHour: number; endHour: number } | null>(null)
  const [eventInput, setEventInput] = useState('')
  const [eventLocation, setEventLocation] = useState('')
  const [eventCategory, setEventCategory] = useState('work')
  const [eventPriority, setEventPriority] = useState<'high' | 'medium' | 'low'>('medium')
  const [eventStartTime, setEventStartTime] = useState('09:00')
  const [eventEndTime, setEventEndTime] = useState('10:00')

  const calendarRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<{ date: string; startY: number } | null>(null)

  const year = currentDate.getFullYear()
  const month = currentDate.getMonth()
  const monthNames = ['一月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一月', '十二月']
  const weekDays = ['日', '一', '二', '三', '四', '五', '六']

  const events = Object.values(db.events)
  const tasks = Object.values(db.tasks)

  const firstDayOfMonth = new Date(year, month, 1)
  const lastDayOfMonth = new Date(year, month + 1, 0)
  const daysInMonth = lastDayOfMonth.getDate()
  const startDayOfWeek = firstDayOfMonth.getDay()
  const calendarDays: (number | null)[] = []
  for (let i = 0; i < startDayOfWeek; i++) calendarDays.push(null)
  for (let d = 1; d <= daysInMonth; d++) calendarDays.push(d)

  const formatDateStr = (day: number) => `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`

  const isToday = (day: number) => {
    const t = new Date()
    return day === t.getDate() && month === t.getMonth() && year === t.getFullYear()
  }

  const getDayEvents = (day: number) => {
    const ds = formatDateStr(day)
    return events.filter(ev => ev.date === ds)
  }

  const getDayTasks = (day: number) => {
    const ds = formatDateStr(day)
    return tasks.filter(t => t.dueDate === ds && !t.done)
  }

  const prevMonth = () => setCurrentDate(new Date(year, month - 1, 1))
  const nextMonth = () => setCurrentDate(new Date(year, month + 1, 1))
  const goToday = () => {
    const today = new Date()
    setCurrentDate(today)
    setSelectedDate(today.toISOString().split('T')[0])
  }
  const prevWeek = () => {
    const d = new Date(currentDate)
    d.setDate(d.getDate() - 7)
    setCurrentDate(d)
  }
  const nextWeek = () => {
    const d = new Date(currentDate)
    d.setDate(d.getDate() + 7)
    setCurrentDate(d)
  }

  const getWeekDates = () => {
    const ref = new Date(currentDate)
    ref.setDate(1)
    ref.setDate(ref.getDate() - ref.getDay())
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(ref)
      d.setDate(ref.getDate() + i)
      return d
    })
  }

  const weekDates = getWeekDates()

  // Grid height in pixels (for drag calculations)
  const getGridHeight = () => calendarRef.current?.getBoundingClientRect().height || 600

  // --- Drag to create ---
  const handleGridMouseDown = (dateStr: string, e: React.MouseEvent) => {
    if (!calendarRef.current) return
    dragRef.current = { date: dateStr, startY: e.clientY }
    setDragCreate({ date: dateStr, startY: e.clientY, endY: e.clientY })
  }

  const handleGridMouseMove = (e: React.MouseEvent) => {
    if (dragResize) {
      const rect = calendarRef.current?.getBoundingClientRect()
      if (!rect) return
      const delta = e.clientY - dragResize.startY
      const ev = events.find(ev => ev.id === dragResize.evId)
      if (!ev) return
      const { hour, durH } = getEventPosition(ev as { startTime?: string; endTime?: string; title: string })
      const hourDelta = delta / rect.height * 24
      if (dragResize.edge === 'top') {
        const newHour = Math.max(0, Math.min(23, Math.round(hour + hourDelta)))
        const newDurH = Math.max(0.5, durH - (newHour - hour))
        if (newDurH >= 0.5) {
          const newStart = `${String(newHour).padStart(2,'0')}:00`
          const endH = hour + durH
          const newEnd = `${String(Math.min(23, endH)).padStart(2,'0')}:00`
          updateEvent(dragResize.evId, { startTime: newStart, endTime: newEnd })
          dragResize.startY = e.clientY
        }
      } else {
        const newEndH = Math.max(1, Math.round(hour + durH + hourDelta))
        const newEnd = `${String(Math.min(23, newEndH)).padStart(2,'0')}:00`
        updateEvent(dragResize.evId, { endTime: newEnd })
        dragResize.startY = e.clientY
      }
      return
    }
    // --- Drag move: move event to different time slot or day ---
    if (dragMove) {
      const rect = calendarRef.current?.getBoundingClientRect()
      if (!rect) return
      const newRelativeY = e.clientY - rect.top + dragMove.offsetY
      const newHour = Math.max(0, Math.min(23, Math.floor((newRelativeY / rect.height) * 24)))
      const durationH = (() => {
        const [sh, sm] = dragMove.startTime.split(':').map(Number)
        const [eh, em] = dragMove.endTime.split(':').map(Number)
        return (eh * 60 + em) - (sh * 60 + sm)
      })()
      const newEndMinutes = Math.min(24 * 60, newHour * 60 + durationH)
      const newStartTime = `${String(newHour).padStart(2,'0')}:00`
      const newEndHour = Math.floor(newEndMinutes / 60)
      const newEndMin = newEndMinutes % 60
      const newEndTime = `${String(newEndHour).padStart(2,'0')}:${String(newEndMin).padStart(2,'0')}`
      // Compute which day based on vertical position
      const dayHeight = rect.height / 7
      const dayIndex = Math.floor((e.clientY - rect.top) / dayHeight)
      const weekDates = getWeekDates()
      const targetDate = weekDates[Math.max(0, Math.min(6, dayIndex))]
      const targetDateStr = targetDate.toISOString().split('T')[0]
      updateEvent(dragMove.evId, { startTime: newStartTime, endTime: newEndTime, date: targetDateStr })
      return
    }
    if (!dragRef.current) return
    setDragCreate(prev => prev ? { ...prev, endY: e.clientY } : null)
  }

  const handleGridMouseUp = () => {
    if (dragResize) { setDragResize(null); return }
    if (dragMove) { setDragMove(null); return }
    if (!dragRef.current || !dragCreate) { dragRef.current = null; setDragCreate(null); return }
    const rect = calendarRef.current?.getBoundingClientRect()
    if (!rect) { dragRef.current = null; setDragCreate(null); return }
    const startY = Math.min(dragCreate.startY, dragCreate.endY) - rect.top
    const endY = Math.max(dragCreate.startY, dragCreate.endY) - rect.top
    const startHour = Math.floor((startY / rect.height) * 24)
    const endHour = Math.ceil((endY / rect.height) * 24)
    if (endHour - startHour < 0.5) { dragRef.current = null; setDragCreate(null); return }
    dragRef.current = null
    setDragCreate(null)
    setNewEventDraft({ date: dragCreate.date, startHour, endHour })
    setEventInput(''); setEventLocation(''); setEventCategory('work'); setEventPriority('medium')
    setEventStartTime(`${String(startHour).padStart(2, '0')}:00`)
    setEventEndTime(`${String(Math.min(23, endHour)).padStart(2, '0')}:00`)
  }

  const handleCreateInline = () => {
    if (!eventInput.trim() || !newEventDraft) return
    const task = createTask(eventInput.trim())
    updateTask(task.id, { dueDate: newEventDraft.date, dueTime: eventStartTime, dueEndTime: eventEndTime, priority: eventPriority })
    const ev = createEvent(eventInput.trim(), newEventDraft.date, task.id, eventStartTime, eventEndTime, eventLocation, eventPriority)
    updateEvent(ev.id, { color: eventCategory })
    setNewEventDraft(null); setEventInput(''); setEventLocation('')
  }

  const handleDeleteEvent = (evId: string) => {
    deleteEvent(evId)
    setExpandedEventId(null)
    setContextMenu(null)
  }

  const handleContextMenu = (e: React.MouseEvent, evId: string) => {
    e.preventDefault()
    setContextMenu({ evId, x: e.clientX, y: e.clientY })
  }

  const copyEvent = (evId: string) => {
    const ev = events.find(e => e.id === evId)
    if (!ev) return
    const newTitle = `${ev.title} (副本)`
    const task = createTask(newTitle)
    updateTask(task.id, { dueDate: ev.date, dueTime: ev.startTime || '09:00', priority: ev.priority || 'medium' })
    const newEv = createEvent(newTitle, ev.date, task.id, ev.startTime || '09:00', ev.endTime || '10:00', ev.location || '', ev.priority || 'medium')
    updateEvent(newEv.id, { color: ev.color || 'work' })
    setContextMenu(null)
  }

  const getDragPreviewStyle = () => {
    if (!dragCreate || !calendarRef.current) return {}
    const rect = calendarRef.current.getBoundingClientRect()
    const top = Math.min(dragCreate.startY, dragCreate.endY) - rect.top
    const height = Math.abs(dragCreate.endY - dragCreate.startY)
    return { top, height: Math.max(height, 40) }
  }

  // --- Mini Month Calendar ---
  const renderMiniCalendar = () => {
    return (
      <div className="glass-card rounded-2xl p-3">
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm font-semibold">{year}年 {monthNames[month]}</span>
          <div className="flex items-center gap-0.5">
            <button onClick={prevMonth} className="p-1 rounded hover:bg-white/10"><ChevronLeft size={13} /></button>
            <button onClick={goToday} className="text-[10px] px-1.5 py-0.5 rounded hover:bg-white/10">今天</button>
            <button onClick={nextMonth} className="p-1 rounded hover:bg-white/10"><ChevronRight size={13} /></button>
          </div>
        </div>
        <div className="grid grid-cols-7 gap-0.5">
          {weekDays.map(d => <div key={d} className="text-center text-[9px] text-[var(--text-secondary)] py-0.5 font-medium">{d}</div>)}
          {calendarDays.map((day, idx) => {
            if (!day) return <div key={`e${idx}`} />
            const dateStr = formatDateStr(day)
            const hasEvents = events.some(ev => ev.date === dateStr) || tasks.some(t => t.dueDate === dateStr && !t.done)
            const isSelected = selectedDate === dateStr
            const isTodayD = isToday(day)
            return (
              <button key={day} onClick={() => { setSelectedDate(dateStr) }}
                className={isTodayD ? 'bg-[var(--accent)] text-white font-bold rounded-lg text-[10px] aspect-square flex items-center justify-center' :
                  isSelected ? 'bg-white/20 ring-1 ring-white/30 rounded-lg text-[10px] aspect-square flex items-center justify-center' :
                    'text-[var(--text-secondary)] hover:bg-white/10 rounded-lg text-[10px] aspect-square flex items-center justify-center'}>
                {day}
              </button>
            )
          })}
        </div>
      </div>
    )
  }

  // --- Timeline Event Block ---
  const renderTimelineEvent = (ev: EventData, isOverlay = false) => {
    const cat = getCategoryColor(ev.color)
    const { hour, durH } = getEventPosition(ev as { startTime?: string; endTime?: string; title: string })
    const pri = getPriorityConfig(ev.priority)
    const top = (hour / 24) * 100
    const height = (durH / 24) * 100
    const isExpanded = expandedEventId === ev.id
    const leftPad = isOverlay ? 48 : 4
    const rightPad = isOverlay ? 12 : 4

    return (
      <div
        key={ev.id}
        className={`absolute rounded-xl px-3 py-2 text-white overflow-hidden cursor-pointer transition-all ${cat.bg} ${isExpanded ? 'z-30 ring-2 ring-white' : 'z-10'}`}
        style={{ top: `${top}%`, height: `${Math.max(height, 6)}%`, minHeight: '32px', left: `${leftPad}px`, right: `${rightPad}px` }}
        onMouseDown={e => { if (e.button === 0) { e.stopPropagation(); e.preventDefault(); setDragMove({ evId: ev.id, date: ev.date, startTime: ev.startTime || '09:00', endTime: ev.endTime || '10:00', startY: e.clientY, offsetY: 0 }) } }}
        onClick={e => { e.stopPropagation(); if (!isExpanded) setExpandedEventId(ev.id) }}
        onContextMenu={e => handleContextMenu(e, ev.id)}
      >
        {/* Priority bar on right edge */}
        <div className="absolute right-0 top-0 bottom-0 w-1.5 rounded-r-xl" style={{ backgroundColor: pri.bar }} />
        <div className="flex items-start justify-between gap-1 pr-3">
          <div className="flex-1 min-w-0">
            <div className="text-[12px] font-bold truncate leading-tight">{ev.title}</div>
            {durH >= 1.5 && (
              <div className="flex items-center gap-2 mt-0.5 text-[10px] opacity-85">
                <span className="flex items-center gap-0.5"><Clock size={8} />{ev.startTime || '09:00'} - {ev.endTime || '10:00'}</span>
                {ev.location && <span className="flex items-center gap-0.5 truncate max-w-[80px]"><MapPin size={8} />{ev.location}</span>}
              </div>
            )}
          </div>
          {isExpanded ? <ChevronUp size={10} /> : <ChevronDown size={10} />}
        </div>
        {/* Resize handles */}
        <div className="absolute left-0 right-0 h-2 cursor-ns-resize z-20" style={{ top: '-1px' }}
          onMouseDown={e => { e.stopPropagation(); e.preventDefault(); setDragResize({ evId: ev.id, date: ev.date, edge: 'top', startY: e.clientY }) }} />
        <div className="absolute left-0 right-0 h-2 cursor-ns-resize z-20" style={{ bottom: '-1px' }}
          onMouseDown={e => { e.stopPropagation(); e.preventDefault(); setDragResize({ evId: ev.id, date: ev.date, edge: 'bottom', startY: e.clientY }) }} />
        {isExpanded && (
          <div className="mt-2 pt-2 border-t border-white/20 space-y-1.5" onClick={e => e.stopPropagation()}>
            <div className="text-[11px] opacity-80"><Clock size={9} className="inline mr-1" />{ev.startTime || '09:00'} - {ev.endTime || '10:00'}</div>
            {ev.location && <div className="text-[11px] opacity-80 truncate"><MapPin size={9} className="inline mr-1" />{ev.location}</div>}
            <div className="text-[11px]"><span className={pri.textColor}>优先级: {pri.label}</span></div>
            <div className="flex items-center gap-1.5 mt-1">
              {CATEGORIES.map(c => {
                const cls = ev.color === c.value ? `${c.bg} text-white border-transparent` : 'glass text-white/60 border-white/20'
                return <button key={c.value} onClick={() => updateEvent(ev.id, { color: c.value })} className={`text-[9px] px-2 py-0.5 rounded-full border transition-all ${cls}`}>{c.label}</button>
              })}
            </div>
            <div className="flex gap-1.5 mt-2">
              {(['low', 'medium', 'high'] as const).map(k => {
                const p = PRIORITY_CONFIG[k]
                const cls = ev.priority === k ? `${p.dot} text-white border-transparent` : 'glass text-white/60 border-white/20'
                return <button key={k} onClick={() => updateEvent(ev.id, { priority: k })} className={`text-[9px] px-2 py-0.5 rounded-full border transition-all ${cls}`}>{p.label}</button>
              })}
            </div>
            <button onClick={() => handleDeleteEvent(ev.id)} className="mt-2 w-full py-1.5 rounded-lg bg-white/20 text-white text-[11px] hover:bg-white/30 transition-colors">删除</button>
          </div>
        )}
      </div>
    )
  }

  // --- Day Event List ---
  const renderDayEventList = (dayEvents: EventData[]) => {
    const sorted = [...dayEvents].sort((a, b) => (a.startTime || '00:00').localeCompare(b.startTime || '00:00'))
    if (sorted.length === 0) {
      return <div className="text-center py-8 text-[var(--text-secondary)]"><Calendar size={28} className="mx-auto mb-2 opacity-20" /><p className="text-xs">这天没有日程</p></div>
    }
    return (
      <div className="space-y-2">
        {sorted.map(ev => {
          const cat = getCategoryColor(ev.color)
          const pri = getPriorityConfig(ev.priority)
          const isExpanded = expandedEventId === ev.id
          const cardCls = isExpanded ? 'glass-card rounded-xl overflow-hidden transition-all ring-2 ring-white/30' : 'glass-card rounded-xl overflow-hidden transition-all'
          return (
            <div key={ev.id} className={cardCls}>
              <div className="flex items-center gap-3 p-3 cursor-pointer" style={{ borderLeft: `3px solid ${cat.accent}` }}
                onClick={() => setExpandedEventId(isExpanded ? null : ev.id)} onContextMenu={e => handleContextMenu(e, ev.id)}>
                <div className={`w-2.5 h-2.5 rounded-full ${pri.dot} flex-shrink-0`} />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-semibold truncate">{ev.title}</div>
                  <div className="text-[11px] text-[var(--text-secondary)] flex items-center gap-2 mt-0.5">
                    <span className="flex items-center gap-0.5"><Clock size={9} />{ev.startTime || '09:00'} - {ev.endTime || '10:00'}</span>
                    {ev.location && <span className="flex items-center gap-0.5 truncate"><MapPin size={9} />{ev.location}</span>}
                  </div>
                </div>
                <div className={`px-1.5 py-0.5 rounded-full text-[9px] font-medium ${cat.bg} text-white`}>{cat.label}</div>
                {isExpanded ? <ChevronUp size={14} className="text-[var(--text-secondary)]" /> : <ChevronDown size={14} className="text-[var(--text-secondary)]" />}
              </div>
              {isExpanded && (
                <div className="px-3 pb-3 pt-0 border-t border-[var(--border)]/30 space-y-2">
                  <div className="flex items-center gap-1.5 pt-2 flex-wrap">
                    {CATEGORIES.map(c => {
                      const cls = ev.color === c.value ? `${c.bg} text-white border-transparent` : 'glass text-[var(--text-secondary)] border-[var(--border)]'
                      return <button key={c.value} onClick={() => updateEvent(ev.id, { color: c.value })} className={`text-[10px] px-2.5 py-1 rounded-full border transition-all ${cls}`}>{c.label}</button>
                    })}
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {(['low', 'medium', 'high'] as const).map(k => {
                      const p = PRIORITY_CONFIG[k]
                      const cls = ev.priority === k ? `${p.dot} text-white border-transparent` : 'glass text-[var(--text-secondary)] border-[var(--border)]'
                      return <button key={k} onClick={() => updateEvent(ev.id, { priority: k })} className={`text-[10px] px-2.5 py-1 rounded-full border transition-all flex items-center gap-1 ${cls}`}><span className={`w-1.5 h-1.5 rounded-full ${p.dot}`} />{p.label}</button>
                    })}
                  </div>
                  <div className="pt-1 space-y-1.5">
                    <div className="flex items-center gap-2 text-[11px] text-[var(--text-secondary)]"><Clock size={10} />{ev.startTime || '09:00'} - {ev.endTime || '10:00'}</div>
                    {ev.location && <div className="flex items-center gap-2 text-[11px] text-[var(--text-secondary)]"><MapPin size={10} />{ev.location}</div>}
                  </div>
                  <div className="flex gap-2 mt-1">
                    <button onClick={() => { copyEvent(ev.id); setExpandedEventId(null) }} className="flex-1 py-2 rounded-xl bg-white/10 text-white/80 text-[12px] hover:bg-white/20 transition-colors flex items-center justify-center gap-1"><Copy size={11} />拷贝</button>
                    <button onClick={() => handleDeleteEvent(ev.id)} className="flex-1 py-2 rounded-xl bg-red-500/20 text-red-400 text-[12px] hover:bg-red-500/30 transition-colors">删除</button>
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </div>
    )
  }

  // Inline create form
  const renderInlineCreateForm = (dateStr: string, isDayView: boolean) => {
    if (!newEventDraft || newEventDraft.date !== dateStr) return null
    const formH = `${((newEventDraft.endHour - newEventDraft.startHour) / 24) * 100}%`
    const topP = `${(newEventDraft.startHour / 24) * 100}%`
    const titleSize = isDayView ? 'text-[15px]' : 'text-[13px]'
    const padding = isDayView ? 'p-3' : 'p-2'
    const gap = isDayView ? 'gap-2' : 'gap-1.5'

    const catBtns = CATEGORIES.map(c => {
      const cls = eventCategory === c.value ? `${c.bg} text-white border-transparent` : 'glass text-[var(--text-secondary)] border-[var(--border)]'
      return <button key={c.value} onMouseDown={e => { e.preventDefault(); setEventCategory(c.value) }} className={`text-[10px] px-2 py-0.5 rounded-full border transition-all ${cls}`}>{c.label}</button>
    })
    const priBtns = (['low', 'medium', 'high'] as const).map(k => {
      const p = PRIORITY_CONFIG[k]
      const cls = eventPriority === k ? 'ring-1 ring-white/50' : 'glass text-[var(--text-secondary)] border-[var(--border)]'
      return <button key={k} onMouseDown={e => { e.preventDefault(); setEventPriority(k) }} className={`text-[10px] px-2 py-0.5 rounded-full border transition-all flex items-center gap-1 ${cls}`}><span className={`w-1.5 h-1.5 rounded-full ${p.dot}`} />{p.label}</button>
    })

    return (
      <div className="absolute left-2 right-2 rounded-xl z-30 flex flex-col" style={{ top: topP, height: formH, minHeight: '40px' }}>
        <div className={`flex-1 bg-[var(--accent)]/20 border-2 border-[var(--accent)] rounded-xl flex flex-col overflow-hidden ${padding} ${gap}`}>
          <input className={`w-full ${titleSize} font-bold bg-transparent outline-none text-[var(--accent)] placeholder:text-white/50`} placeholder="日程名称..."
            value={eventInput} onChange={e => setEventInput(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') handleCreateInline(); if (e.key === 'Escape') setNewEventDraft(null) }}
            onBlur={() => { if (!eventInput.trim()) setNewEventDraft(null) }} autoFocus />
          <div className="flex items-center gap-1.5">
            <Clock size={10} className="text-[var(--text-secondary)]" />
            <select className="text-[11px] bg-transparent outline-none cursor-pointer text-[var(--accent)]" value={eventStartTime} onChange={e => setEventStartTime(e.target.value)}>{TIME_OPTIONS.map(t => <option key={t} value={t}>{t}</option>)}</select>
            <span className="text-[var(--text-secondary)] text-[10px]">-</span>
            <select className="text-[11px] bg-transparent outline-none cursor-pointer text-[var(--accent)]" value={eventEndTime} onChange={e => setEventEndTime(e.target.value)}>{TIME_OPTIONS.map(t => <option key={t} value={t}>{t}</option>)}</select>
            <span className="text-[var(--text-secondary)]">|</span>
            <MapPin size={10} className="text-[var(--text-secondary)]" />
            <input className="flex-1 text-[11px] bg-transparent outline-none text-[var(--accent)] placeholder:text-white/50" placeholder="地点..." value={eventLocation} onChange={e => setEventLocation(e.target.value)} />
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">{catBtns}<div className="h-3 w-px bg-[var(--border)]" />{priBtns}</div>
          <button onMouseDown={e => { e.preventDefault(); handleCreateInline() }} className="w-full py-1.5 rounded-lg bg-[var(--accent)] text-white text-[12px] font-medium hover:opacity-90 mt-auto">创建</button>
        </div>
      </div>
    )
  }

  const dayViewDate = selectedDate || new Date().toISOString().split('T')[0]

  // Context menu
  const contextMenuEv = contextMenu ? events.find(e => e.id === contextMenu.evId) : null

  return (
    <div className="h-full flex flex-col relative" onClick={() => { setContextMenu(null); setExpandedEventId(null) }}>
      {/* Header */}
      <div className="px-4 py-3 border-b border-[var(--border)] flex items-center justify-between">
        <div className="flex items-center gap-3">
          <h2 className="text-lg font-semibold">
            {viewMode === 'week' ? (() => {
              const wd = getWeekDates()
              return `${wd[0].getMonth()+1}月${wd[0].getDate()}日 - ${wd[6].getMonth()+1}月${wd[6].getDate()}日`
            })() : `${year}年 ${monthNames[month]}`}
          </h2>
          {viewMode === 'month' && (
            <div className="flex items-center gap-1">
              <button onClick={prevMonth} className="p-1.5 rounded-lg glass-card hover:bg-[var(--glass-bg)]"><ChevronLeft size={18} /></button>
              <button onClick={goToday} className="px-3 py-1 rounded-lg glass-card text-sm">今天</button>
              <button onClick={nextMonth} className="p-1.5 rounded-lg glass-card hover:bg-[var(--glass-bg)]"><ChevronRight size={18} /></button>
            </div>
          )}
          {viewMode === 'week' && (
            <div className="flex items-center gap-1">
              <button onClick={prevWeek} className="p-1.5 rounded-lg glass-card hover:bg-[var(--glass-bg)]"><ChevronLeft size={18} /></button>
              <button onClick={goToday} className="px-3 py-1 rounded-lg glass-card text-sm">今天</button>
              <button onClick={nextWeek} className="p-1.5 rounded-lg glass-card hover:bg-[var(--glass-bg)]"><ChevronRight size={18} /></button>
            </div>
          )}
        </div>
      </div>

      {/* Calendar Content */}
      <div className="flex-1 flex overflow-hidden" onMouseMove={handleGridMouseMove} onMouseUp={handleGridMouseUp} onMouseLeave={handleGridMouseUp}>

        {/* ===== MONTH VIEW ===== */}
        {viewMode === 'month' && (
          <div className="flex-1 overflow-auto p-4">
            <div className="grid grid-cols-7 gap-1 mb-2">
              {weekDays.map(d => <div key={d} className="text-center text-xs font-medium text-[var(--text-secondary)] py-2">{d}</div>)}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {calendarDays.map((day, idx) => {
                if (!day) return <div key={`e${idx}`} className="aspect-square" />
                const dayEvents = getDayEvents(day)
                const dayTasks = getDayTasks(day)
                const hasContent = dayEvents.length > 0 || dayTasks.length > 0
                const isSel = selectedDate === formatDateStr(day)
                return (
                  <button key={day}
                    onClick={() => { setSelectedDate(formatDateStr(day)); onViewChange('day') }}
                    onDoubleClick={() => { setSelectedDate(formatDateStr(day)); onViewChange('day') }}
                    className={`aspect-square p-1.5 rounded-xl flex flex-col items-start transition-all text-sm overflow-hidden ${isToday(day) ? 'bg-[var(--accent)] text-white font-semibold shadow-md' : isSel ? 'bg-[var(--glass-bg)] ring-2 ring-[var(--accent)]' : 'hover:bg-[var(--glass-bg)]'}`}>
                    <span>{day}</span>
                    {(dayEvents.length > 0 || dayTasks.length > 0) && (
                      <div className="w-full mt-1 flex flex-col gap-0.5 overflow-hidden">
                        {dayTasks.slice(0, 1).map(t => (
                          <div key={t.id} className="text-[9px] truncate px-1 py-0.5 rounded bg-green-500/70 text-white leading-tight">{t.text}</div>
                        ))}
                        {dayEvents.slice(0, 1).map(ev => (
                          <div key={ev.id} className="text-[9px] truncate px-1 py-0.5 rounded text-white leading-tight" style={{ backgroundColor: getCategoryColor(ev.color).accent }}>{ev.title}</div>
                        ))}
                        {dayEvents.length + dayTasks.length > 2 && (
                          <div className="text-[8px] opacity-70 px-1">+{dayEvents.length + dayTasks.length - 2}</div>
                        )}
                      </div>
                    )}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {/* ===== WEEK VIEW ===== */}
        {viewMode === 'week' && (
          <div className="flex-1 flex flex-col overflow-hidden p-4">
            <div className="grid grid-cols-[48px_1fr_1fr_1fr_1fr_1fr_1fr_1fr] gap-2 mb-2 flex-shrink-0">
              <div />
              {weekDates.map((date, idx) => {
                const isTodayWeek = date.toDateString() === new Date().toDateString()
                return (
                  <div key={idx} className={`text-center py-2 rounded-xl ${isTodayWeek ? 'bg-[var(--accent)] text-white' : 'glass-card'}`}>
                    <div className="text-xs opacity-70">{weekDays[idx]}</div>
                    <div className="text-lg font-semibold">{date.getDate()}</div>
                  </div>
                )
              })}
            </div>
            <div className="flex-1 grid grid-cols-[48px_1fr_1fr_1fr_1fr_1fr_1fr_1fr] gap-2 overflow-y-auto" style={{ maxHeight: 'calc(100vh - 200px)' }} ref={calendarRef}>
              <div className="flex flex-col">
                {Array.from({ length: 24 }, (_, i) => i).filter(h => h % 2 === 0).map(h => (
                  <div key={h} className="text-[10px] text-[var(--text-secondary)] text-right pr-2 flex items-start justify-end" style={{ height: `${100 / 12}%`, paddingTop: '2px' }}>{`${String(h).padStart(2, '0')}:00`}</div>
                ))}
              </div>
              {weekDates.map((date, dIdx) => {
                const dateStr = date.toISOString().split('T')[0]
                const dayEvents = events.filter(ev => ev.date === dateStr)
                const isDraggingThisDay = dragCreate?.date === dateStr
                const dragStyle = isDraggingThisDay ? getDragPreviewStyle() : {} as { top: number; height: number }
                return (
                  <div key={dIdx} className="flex flex-col rounded-xl glass overflow-hidden relative min-h-0"
                    onMouseMove={handleGridMouseMove} onMouseUp={handleGridMouseUp} onMouseLeave={handleGridMouseUp}>
                    <div className="absolute inset-0 cursor-crosshair z-10" style={{ padding: '4px 2px' }} onMouseDown={e => handleGridMouseDown(dateStr, e)} />
                    <div className="absolute inset-0 pointer-events-none" style={{ padding: '4px 2px' }}>
                      {dayEvents.map(ev => renderTimelineEvent(ev as EventData))}
                    </div>
                    {isDraggingThisDay && <div className="absolute left-2 right-2 rounded-xl bg-[var(--accent)]/40 border-2 border-dashed border-[var(--accent)] pointer-events-none z-20" style={{ top: `${dragStyle.top}px`, height: `${dragStyle.height}px`, minHeight: '40px' }} />}
                    {renderInlineCreateForm(dateStr, false)}
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* ===== DAY VIEW ===== */}
        {viewMode === 'day' && (
          <div className="flex-1 flex gap-4 p-4 overflow-hidden">
            {/* Left: timeline */}
            <div className="flex-1 flex gap-4 min-h-0" ref={calendarRef}>
              <div className="w-14 flex-shrink-0 flex flex-col">
                {Array.from({ length: 24 }, (_, i) => i).filter(h => h % 2 === 0).map(h => (
                  <div key={h} className="text-[11px] text-[var(--text-secondary)] text-right pr-3 flex items-start justify-end" style={{ height: `${100 / 12}%`, paddingTop: '2px' }}>{`${String(h).padStart(2, '0')}:00`}</div>
                ))}
              </div>
              <div className="flex-1 rounded-xl glass overflow-hidden relative min-h-0"
                onMouseMove={handleGridMouseMove} onMouseUp={handleGridMouseUp} onMouseLeave={handleGridMouseUp}>
                <div className="absolute inset-0 cursor-crosshair z-10" onMouseDown={e => handleGridMouseDown(dayViewDate, e)} />
                <div className="absolute inset-0 pointer-events-none" style={{ padding: '4px 12px 4px 0' }}>
                  {events.filter(ev => ev.date === dayViewDate).map(ev => renderTimelineEvent(ev as EventData, true))}
                </div>
                {dragCreate && <div className="absolute left-12 right-3 rounded-xl bg-[var(--accent)]/40 border-2 border-dashed border-[var(--accent)] pointer-events-none z-20" style={{ top: `${getDragPreviewStyle().top}px`, height: `${getDragPreviewStyle().height}px`, minHeight: '40px' }} />}
                {renderInlineCreateForm(dayViewDate, true)}
              </div>
            </div>
            {/* Right sidebar */}
            <div className="w-72 flex-shrink-0 flex flex-col gap-3 overflow-y-auto">
              {renderMiniCalendar()}
              <div className="glass-card rounded-2xl p-3 flex-1">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-semibold">日程</span>
                  <span className="text-[10px] text-[var(--text-secondary)]">{dayViewDate}</span>
                </div>
                {renderDayEventList(events.filter(ev => ev.date === dayViewDate) as EventData[])}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Context Menu */}
      {contextMenu && contextMenuEv && (
        <div className="fixed z-[300] glass-card rounded-xl shadow-2xl py-1 min-w-[140px]"
          style={{ top: contextMenu.y, left: contextMenu.x }}
          onClick={e => e.stopPropagation()}>
          <button className="w-full px-4 py-2.5 text-sm text-left hover:bg-white/20 flex items-center gap-2" onClick={() => { setEditTitle(contextMenuEv.title); setEditDate(contextMenuEv.date); setEditStartTime(contextMenuEv.startTime || '09:00'); setEditEndTime(contextMenuEv.endTime || '10:00'); setEditColor(contextMenuEv.color || 'work'); setEditPriority(contextMenuEv.priority || 'medium'); setEditingEvent({ ev: contextMenuEv as EventData }); setContextMenu(null) }}>
            <Edit3 size={14} />编辑
          </button>
          <button className="w-full px-4 py-2.5 text-sm text-left hover:bg-white/20 flex items-center gap-2" onClick={() => copyEvent(contextMenu.evId)}>
            <Copy size={14} />拷贝日程
          </button>
          <div className="border-t border-[var(--border)]/30 my-1" />
          <button className="w-full px-4 py-2.5 text-sm text-left hover:bg-red-500/20 text-red-400 flex items-center gap-2" onClick={() => handleDeleteEvent(contextMenu.evId)}>
            <Trash2 size={14} />删除
          </button>
        </div>
      )}

      {/* Edit Event Dialog */}
      {editingEvent && (
        <div className="fixed inset-0 z-[400] flex items-center justify-center" onClick={() => setEditingEvent(null)}>
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
          <div className="relative glass-card rounded-2xl p-5 w-80 max-w-[90vw]" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <span className="font-semibold">编辑日程</span>
              <button onClick={() => setEditingEvent(null)} className="p-1 rounded-lg hover:bg-white/20"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>
            </div>
            <input
              className="w-full px-3 py-2.5 rounded-xl glass text-sm mb-3 outline-none"
              value={editTitle}
              onChange={e => setEditTitle(e.target.value)}
              placeholder="日程标题"
              autoFocus
            />
            <div className="flex gap-2 mb-3">
              <input type="date" className="flex-1 px-3 py-2 rounded-xl glass text-sm outline-none" value={editDate} onChange={e => setEditDate(e.target.value)} />
            </div>
            <div className="flex gap-2 mb-3">
              <div className="flex-1">
                <label className="text-[10px] text-[var(--text-secondary)] block mb-1">开始</label>
                <select className="w-full px-3 py-2 rounded-xl glass text-sm outline-none" value={editStartTime} onChange={e => setEditStartTime(e.target.value)}>
                  {TIME_OPTIONS.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div className="flex-1">
                <label className="text-[10px] text-[var(--text-secondary)] block mb-1">结束</label>
                <select className="w-full px-3 py-2 rounded-xl glass text-sm outline-none" value={editEndTime} onChange={e => setEditEndTime(e.target.value)}>
                  {TIME_OPTIONS.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
            </div>
            <div className="mb-3">
              <label className="text-[10px] text-[var(--text-secondary)] block mb-1">分类</label>
              <div className="flex gap-1.5">
                {CATEGORIES.map(c => (
                  <button key={c.value} onClick={() => setEditColor(c.value)} className={`flex-1 py-2 rounded-xl text-xs font-medium border transition-all ${editColor === c.value ? `${c.bg} text-white border-transparent` : 'glass border-[var(--border)] text-[var(--text-secondary)]'}`}>{c.label}</button>
                ))}
              </div>
            </div>
            <div className="mb-4">
              <label className="text-[10px] text-[var(--text-secondary)] block mb-1">优先级</label>
              <div className="flex gap-1.5">
                {(['low','medium','high'] as const).map(k => {
                  const p = PRIORITY_CONFIG[k]
                  return <button key={k} onClick={() => setEditPriority(k)} className={`flex-1 py-2 rounded-xl text-xs font-medium border transition-all flex items-center justify-center gap-1 ${editPriority === k ? `${p.dot} text-white border-transparent` : 'glass border-[var(--border)] text-[var(--text-secondary)]'}`}>{p.label}</button>
                })}
              </div>
            </div>
            <div className="flex gap-2">
              <button onClick={() => { updateEvent(editingEvent.ev.id, { title: editTitle, date: editDate, startTime: editStartTime, endTime: editEndTime, color: editColor, priority: editPriority }); setEditingEvent(null) }} className="flex-1 py-2.5 rounded-xl bg-[var(--accent)] text-white text-sm font-medium">保存</button>
              <button onClick={() => { setEditingEvent(null) }} className="flex-1 py-2.5 rounded-xl glass text-sm">取消</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
