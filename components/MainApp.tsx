'use client'

import React, { useState } from 'react'
import { Sun, Moon, Monitor, Settings, X, Mic, Zap, PanelsTopLeft, ListTodo, LayoutDashboard, Network, CheckSquare, Calendar } from 'lucide-react'
import { ThemeToggle } from './ThemeToggle'
import { AICommandPanel } from './AICommandPanel'
import { useDB } from '@/lib/db'
import { useAuth, signUp, signIn, signOut } from '@/lib/auth'
import { useTaskNotifications, requestNotificationPermission, notificationsSupported } from '@/lib/notifications'

type Tab = 'mindmap' | 'tasks' | 'calendar'
type ViewMode = 'month' | 'week' | 'day'

export function MainApp() {
  const { user, loading: authLoading } = useAuth()
  const { db, setTheme, exportDB, importDB, userId, syncStatus, syncNow, setUserId } = useDB()
  const [activeTab, setActiveTab] = useState<Tab>('mindmap')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [activeView, setActiveView] = useState<ViewMode>('day')

  const [MindMapPanel, setMindMapPanel] = useState<any>(null)
  const [TaskPanel, setTaskPanel] = useState<any>(null)
  const [CalendarPanel, setCalendarPanel] = useState<any>(null)

  // Initialize task notifications
  useTaskNotifications()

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
                <div className="text-xs text-[var(--text-secondary)] mt-1">日历</div>
              </div>
            </div>

            {/* Account & Sync */}
            <div>
              <label className="text-sm font-medium text-[var(--text-secondary)] mb-2 block">账号同步</label>
              {authLoading ? (
                <div className="text-sm text-[var(--text-secondary)] py-2">加载中...</div>
              ) : user ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm">已登录：{user.username || user.email}</span>
                    <span className={`text-xs px-2 py-0.5 rounded-full ${syncStatus === 'syncing' ? 'bg-yellow-500/20 text-yellow-400' : syncStatus === 'error' ? 'bg-red-500/20 text-red-400' : 'bg-green-500/20 text-green-400'}`}>
                      {syncStatus === 'syncing' ? '同步中...' : syncStatus === 'error' ? '同步失败' : '已同步'}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => syncNow()} className="flex-1 py-2 rounded-2xl bg-[var(--accent)] text-white text-sm font-medium disabled:opacity-50" disabled={syncStatus === 'syncing'}>
                      立即同步
                    </button>
                    <button onClick={async () => { await signOut(); setUserId(null) }} className="flex-1 py-2 rounded-2xl glass text-sm">
                      退出登录
                    </button>
                  </div>
                </div>
              ) : (
                <AuthPanel onSuccess={(uid) => setUserId(uid)} />
              )}
            </div>

            {/* Data backup */}
            <div>
              <label className="text-sm font-medium text-[var(--text-secondary)] mb-2 block">数据备份</label>
              <div className="flex gap-2">
                <button
                  onClick={() => {
                    const json = exportDB()
                    const blob = new Blob([json], { type: 'application/json' })
                    const url = URL.createObjectURL(blob)
                    const a = document.createElement('a')
                    a.href = url
                    a.download = `mindtask-backup-${new Date().toISOString().split('T')[0]}.json`
                    a.click()
                    URL.revokeObjectURL(url)
                  }}
                  className="flex-1 py-2.5 rounded-2xl bg-[var(--accent)] text-white text-sm font-medium"
                >
                  导出备份
                </button>
                <label className="flex-1 py-2.5 rounded-2xl glass text-sm font-medium text-center cursor-pointer">
                  导入备份
                  <input type="file" accept=".json" className="hidden"
                    onChange={e => {
                      const f = e.target.files?.[0]
                      if (!f) return
                      const reader = new FileReader()
                      reader.onload = ev => {
                        try {
                          importDB(ev.target?.result as string)
                          window.location.reload()
                        } catch {
                          alert('导入失败，无效的备份文件')
                        }
                      }
                      reader.readAsText(f)
                      e.target.value = ''
                    }}
                  />
                </label>
              </div>
              <p className="text-[10px] text-[var(--text-secondary)] mt-1.5">备份包含所有脑图、任务和日程数据</p>
            </div>

            {/* Notification permission */}
            <div>
              <label className="text-sm font-medium text-[var(--text-secondary)] mb-2 block">任务提醒</label>
              <button
                onClick={async () => {
                  if (notificationsSupported()) {
                    alert('浏览器已授权通知权限')
                  } else {
                    const granted = await requestNotificationPermission()
                    if (granted) {
                      alert('已开启任务提醒！浏览器会准时通知到期的任务。')
                    } else {
                      alert('通知权限被拒绝，请在浏览器设置中开启')
                    }
                  }
                }}
                className="w-full py-2.5 rounded-2xl glass text-sm font-medium"
              >
                {notificationsSupported() ? '🔔 通知已开启' : '🔕 点击开启任务提醒'}
              </button>
              <p className="text-[10px] text-[var(--text-secondary)] mt-1.5">到期前5分钟发送浏览器通知</p>
            </div>

            <div className="text-center text-xs text-[var(--text-secondary)] pt-2">MindTask v1.0 · 脑图 × 任务 × 日历</div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="h-screen flex flex-col bg-[var(--bg-primary)]">
      {/* Header */}
      <header className="flex items-center justify-between px-5 py-3 glass border-b border-[var(--border)] h-14">
        {/* Left: MindTask branding */}
        <div className="flex items-center gap-2">
          <PanelsTopLeft className="text-[var(--accent)]" size={22} />
          <h1 className="text-lg font-semibold">MindTask</h1>
        </div>

        {/* Center: 脑图/任务/日历 tabs */}
        <div className="flex items-center gap-1">
          <button
            onClick={() => setActiveTab('mindmap')}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium transition-all ${activeTab === 'mindmap' ? 'bg-[var(--accent)] text-white shadow-md' : 'glass hover:bg-[var(--glass-bg)]'}`}
          >
            <Network size={16} />
            脑图
          </button>
          <button
            onClick={() => setActiveTab('tasks')}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium transition-all ${activeTab === 'tasks' ? 'bg-[var(--accent)] text-white shadow-md' : 'glass hover:bg-[var(--glass-bg)]'}`}
          >
            <CheckSquare size={16} />
            任务
          </button>
          <button
            onClick={() => setActiveTab('calendar')}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium transition-all ${activeTab === 'calendar' ? 'bg-[var(--accent)] text-white shadow-md' : 'glass hover:bg-[var(--glass-bg)]'}`}
          >
            <Calendar size={16} />
            日历
          </button>
        </div>

        {/* Right: AI + controls */}
        <div className="flex items-center gap-2">
          <button className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-all bg-gradient-to-r from-purple-500 to-indigo-500 text-white shadow-lg">
            <Zap size={12} />
            AI 开
          </button>
          <button className="p-2.5 rounded-xl glass-card hover:bg-[var(--glass-bg)] transition-all" title="语音输入（AI模式）">
            <Mic size={18} />
          </button>
          <ThemeToggle />
          <button onClick={() => setSettingsOpen(true)} className="p-2 rounded-xl glass-card hover:bg-[var(--glass-bg)] transition-all" title="设置">
            <Settings size={18} />
          </button>
        </div>
      </header>

      {/* Calendar View Switcher — centered below header, only when calendar tab active */}
      {activeTab === 'calendar' && (
        <div className="flex items-center justify-center gap-2 px-4 py-2 border-b border-[var(--border)]">
          <button
            onClick={() => setActiveView('day')}
            className={`flex items-center justify-center gap-2 px-5 py-2 rounded-xl text-sm font-medium transition-all ${activeView === 'day' ? 'bg-[var(--accent)] text-white shadow-sm' : 'glass text-[var(--text-secondary)]'}`}
          >
            <ListTodo size={15} />
            日
          </button>
          <button
            onClick={() => setActiveView('week')}
            className={`flex items-center justify-center gap-2 px-5 py-2 rounded-xl text-sm font-medium transition-all ${activeView === 'week' ? 'bg-[var(--accent)] text-white shadow-sm' : 'glass text-[var(--text-secondary)]'}`}
          >
            <LayoutDashboard size={15} />
            周
          </button>
          <button
            onClick={() => setActiveView('month')}
            className={`flex items-center justify-center gap-2 px-5 py-2 rounded-xl text-sm font-medium transition-all ${activeView === 'month' ? 'bg-[var(--accent)] text-white shadow-sm' : 'glass text-[var(--text-secondary)]'}`}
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

      {renderSettings()}
    </div>
  )
}

// ---- Auth Panel (inline in settings) ----
function AuthPanel({ onSuccess }: { onSuccess: (userId: string) => void }) {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [username, setUsername] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      if (mode === 'register') {
        const res = await signUp(email, password, username)
        if (res.error) { setError(res.error); return }
        // After register, sign in
        const res2 = await signIn(email, password)
        if (res2.error) { setError(res2.error); return }
      } else {
        const res = await signIn(email, password)
        if (res.error) { setError(res.error); return }
      }
      const { data: { user } } = await import('@/lib/supabase').then(m => m.supabase.auth.getUser())
      if (user) onSuccess(user.id)
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      {mode === 'register' && (
        <input
          type="text"
          placeholder="用户名"
          value={username}
          onChange={e => setUsername(e.target.value)}
          className="w-full px-4 py-3 rounded-2xl glass-card text-sm outline-none"
          required
        />
      )}
      <input
        type="email"
        placeholder="邮箱"
        value={email}
        onChange={e => setEmail(e.target.value)}
        className="w-full px-4 py-3 rounded-2xl glass-card text-sm outline-none"
        required
      />
      <input
        type="password"
        placeholder="密码"
        value={password}
        onChange={e => setPassword(e.target.value)}
        className="w-full px-4 py-3 rounded-2xl glass-card text-sm outline-none"
        required
        minLength={6}
      />
      {error && <p className="text-red-400 text-xs">{error}</p>}
      <button
        type="submit"
        disabled={loading}
        className="w-full py-3 rounded-2xl bg-[var(--accent)] text-white text-sm font-medium disabled:opacity-50"
      >
        {loading ? '处理中...' : mode === 'login' ? '登录' : '注册'}
      </button>
      <p className="text-center text-xs text-[var(--text-secondary)]">
        {mode === 'login' ? '还没有账号？' : '已有账号？'}
        <button type="button" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError('') }} className="ml-1 text-[var(--accent)]">
          {mode === 'login' ? '注册' : '登录'}
        </button>
      </p>
    </form>
  )
}