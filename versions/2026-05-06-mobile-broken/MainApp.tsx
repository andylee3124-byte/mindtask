'use client'

import React, { useState } from 'react'
import { Layout, CheckSquare, Calendar, Network, Sun, Moon, Monitor, Settings, X, ListTodo, LayoutDashboard, Plus, ChevronLeft } from 'lucide-react'
import { ThemeToggle } from './ThemeToggle'
import { AICommandPanel } from './AICommandPanel'
import { useDB } from '@/lib/db'

type Tab = 'mindmap' | 'tasks' | 'calendar'
type ViewMode = 'month' | 'week' | 'day'

export function MainApp() {
  const { db, setTheme } = useDB()
  const [activeTab, setActiveTab] = useState<Tab>('mindmap')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [activeView, setActiveView] = useState<ViewMode>('day')
  const [headerCollapsed, setHeaderCollapsed] = useState(false)

  const [MindMapPanel, setMindMapPanel] = useState<any>(null)
  const [TaskPanel, setTaskPanel] = useState<any>(null)
  const [CalendarPanel, setCalendarPanel] = useState<any>(null)

  React.useEffect(() => {
    import('./MindMapPanel').then(m => setMindMapPanel(() => m.MindMapPanel))
    import('./TaskPanel').then(m => setTaskPanel(() => m.TaskPanel))
    import('./CalendarPanel').then(m => setCalendarPanel(() => m.CalendarPanel))
  }, [])

  const renderSettings = () => {
    if (!settingsOpen) return null
    return (
      <div className="fixed inset-0 bg-black/20 backdrop-blur-sm flex items-end justify-center z-50" onClick={() => setSettingsOpen(false)}>
        <div className="glass-card rounded-t-3xl w-full max-w-md shadow-2xl pb-12" onClick={e => e.stopPropagation()}>
          <div className="w-12 h-1 bg-[var(--border)] rounded-full mx-auto mt-3 mb-2" />
          <div className="flex items-center justify-between px-6 py-4">
            <h2 className="text-lg font-semibold">设置</h2>
            <button onClick={() => setSettingsOpen(false)} className="p-1.5 hover:bg-white/20 rounded-xl"><X size={18} /></button>
          </div>
          <div className="px-6 pb-6 space-y-5">
            <div>
              <label className="text-sm font-medium text-[var(--text-secondary)] mb-2 block">外观</label>
              <div className="flex gap-2">
                {[{ value: 'light', icon: <Sun size={16} />, label: '浅色' }, { value: 'dark', icon: <Moon size={16} />, label: '深色' }, { value: 'system', icon: <Monitor size={16} />, label: '跟随' }].map(opt => (
                  <button key={opt.value} onClick={() => setTheme(opt.value as any)} className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-2xl text-sm transition-all ${db.settings.theme === opt.value ? 'bg-[var(--accent)] text-white' : 'glass hover:bg-[var(--glass-bg)]'}`}>
                    {opt.icon}{opt.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex gap-3">
              <div className="flex-1 glass-card rounded-2xl p-4 text-center">
                <div className="text-2xl font-bold text-[var(--accent)]">{Object.keys(db.mindmaps).length}</div>
                <div className="text-xs text-[var(--text-secondary)] mt-1">脑图</div>
              </div>
              <div className="flex-1 glass-card rounded-2xl p-4 text-center">
                <div className="text-2xl font-bold text-[var(--accent)]">{Object.keys(db.tasks).length}</div>
                <div className="text-xs text-[var(--text-secondary)] mt-1">任务</div>
              </div>
              <div className="flex-1 glass-card rounded-2xl p-4 text-center">
                <div className="text-2xl font-bold text-[var(--accent)]">{Object.keys(db.events).length}</div>
                <div className="text-xs text-[var(--text-secondary)] mt-1">事件</div>
              </div>
            </div>
            <div className="text-center text-xs text-[var(--text-secondary)] pt-2">MindTask v1.0 · 脑图 × 任务 × 日历</div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="h-screen flex flex-col bg-[var(--bg-primary)]">
      {/* Compact Header */}
      <header className={`flex items-center justify-between px-4 py-2.5 glass border-b border-[var(--border)] transition-all ${headerCollapsed ? 'h-12' : 'h-14'}`}>
        <div className="flex items-center gap-2">
          <button onClick={() => setActiveTab('mindmap')} className="flex items-center gap-1.5">
            <Layout className="text-[var(--accent)]" size={20} />
            <span className="text-base font-semibold">MindTask</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <AICommandPanel />
          <ThemeToggle />
          <button onClick={() => setSettingsOpen(true)} className="p-2 rounded-2xl glass-card hover:bg-[var(--glass-bg)] transition-all">
            <Settings size={17} />
          </button>
        </div>
      </header>

      {/* Calendar View Switcher - only shown in calendar tab */}
      {activeTab === 'calendar' && (
        <div className="flex items-center justify-center py-2 px-4 gap-1 glass border-b border-[var(--border)]">
          <button
            onClick={() => setActiveView('day')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-2xl text-sm font-medium transition-all ${activeView === 'day' ? 'bg-[var(--accent)] text-white' : 'glass text-[var(--text-secondary)]'}`}
          >
            <ListTodo size={15} />
            日
          </button>
          <button
            onClick={() => setActiveView('week')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-2xl text-sm font-medium transition-all ${activeView === 'week' ? 'bg-[var(--accent)] text-white' : 'glass text-[var(--text-secondary)]'}`}
          >
            <LayoutDashboard size={15} />
            周
          </button>
          <button
            onClick={() => setActiveView('month')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-2xl text-sm font-medium transition-all ${activeView === 'month' ? 'bg-[var(--accent)] text-white' : 'glass text-[var(--text-secondary)]'}`}
          >
            <Calendar size={15} />
            月
          </button>
        </div>
      )}

      {/* Content Area */}
      <main className="flex-1 overflow-hidden relative">
        {activeTab === 'mindmap' && MindMapPanel && <MindMapPanel />}
        {activeTab === 'tasks' && TaskPanel && <TaskPanel />}
        {activeTab === 'calendar' && CalendarPanel && <CalendarPanel activeView={activeView} onViewChange={setActiveView} />}
      </main>

      {/* Bottom Tab Bar - Mobile first */}
      <nav className="glass border-t border-[var(--border)] pb-safe">
        {/* Safe area padding for iPhone notch/homebar */}
        <div className="flex items-center justify-around py-2 px-4" style={{ paddingBottom: 'max(2px, env(safe-area-inset-bottom))' }}>
          <button
            onClick={() => setActiveTab('mindmap')}
            className={`flex flex-col items-center gap-0.5 px-6 py-1.5 rounded-2xl transition-all ${activeTab === 'mindmap' ? 'text-[var(--accent)]' : 'text-[var(--text-secondary)]'}`}
          >
            <Network size={22} />
            <span className="text-[10px] font-medium">脑图</span>
            {activeTab === 'mindmap' && <span className="w-1 h-1 rounded-full bg-[var(--accent)] mt-0.5" />}
          </button>
          <button
            onClick={() => setActiveTab('tasks')}
            className={`flex flex-col items-center gap-0.5 px-6 py-1.5 rounded-2xl transition-all ${activeTab === 'tasks' ? 'text-[var(--accent)]' : 'text-[var(--text-secondary)]'}`}
          >
            <CheckSquare size={22} />
            <span className="text-[10px] font-medium">任务</span>
            {activeTab === 'tasks' && <span className="w-1 h-1 rounded-full bg-[var(--accent)] mt-0.5" />}
          </button>
          <button
            onClick={() => setActiveTab('calendar')}
            className={`flex flex-col items-center gap-0.5 px-6 py-1.5 rounded-2xl transition-all ${activeTab === 'calendar' ? 'text-[var(--accent)]' : 'text-[var(--text-secondary)]'}`}
          >
            <Calendar size={22} />
            <span className="text-[10px] font-medium">日历</span>
            {activeTab === 'calendar' && <span className="w-1 h-1 rounded-full bg-[var(--accent)] mt-0.5" />}
          </button>
        </div>
      </nav>

      {renderSettings()}
    </div>
  )
}