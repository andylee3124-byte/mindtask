'use client'

import React, { useState, useEffect, useRef } from 'react'
import { Mic, MicOff, X, Check, AlertCircle, Zap, Undo2, RefreshCw } from 'lucide-react'
import { useDB } from '@/lib/db'
import { parseVoiceCommand, parseVoiceCommandFallback, AICommand, AISuggestion } from '@/lib/ai'
import { autoReschedule, applyRescheduleResult, RescheduleResult } from '@/lib/scheduler'

interface UndoEntry {
  timestamp: number
  description: string
  reverse: () => void
}

export function AICommandPanel() {
  const db = useDB()
  const [listening, setListening] = useState(false)
  const [transcript, setTranscript] = useState('')
  const [aiMode, setAIMode] = useState(true)
  const [loading, setLoading] = useState(false)
  const [command, setCommand] = useState<AICommand | null>(null)
  const [result, setResult] = useState<RescheduleResult | null>(null)
  const [suggestion, setSuggestion] = useState<AISuggestion | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [supported, setSupported] = useState(true)
  const [undoStack, setUndoStack] = useState<UndoEntry[]>([])
  const [showUndoPanel, setShowUndoPanel] = useState(false)
  const [apiKeyMissing, setApiKeyMissing] = useState(false)

  const recognitionRef = useRef<any>(null)

  useEffect(() => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    if (!SpeechRecognition) { setSupported(false); return }

    const recognition = new SpeechRecognition()
    recognition.continuous = false
    recognition.interimResults = true
    recognition.lang = 'zh-CN'

    recognition.onresult = (event: any) => {
      const results = Array.from(event.results)
      const text = results.map((r: any) => r[0].transcript).join('')
      setTranscript(text)

      const last: any = results[results.length - 1]
      if (last.isFinal) {
        setListening(false)
        handleFinalTranscript(text)
      }
    }

    recognition.onerror = (event: any) => {
      if (event.error !== 'no-speech') setError(`识别出错: ${event.error}`)
      setListening(false)
    }

    recognition.onend = () => setListening(false)
    recognitionRef.current = recognition
  }, [aiMode])

  async function handleFinalTranscript(text: string) {
    setLoading(true)
    setError(null)
    setCommand(null)
    setResult(null)
    setSuggestion(null)

    try {
      let cmd: AICommand
      if (aiMode) {
        try {
          cmd = await parseVoiceCommand(text)
          setApiKeyMissing(false)
        } catch (err: any) {
          if (err.message?.includes('API key') || err.message?.includes('not configured')) {
            setApiKeyMissing(true)
            setError('MiniMax API key 未配置，请在 .env.local 设置 NEXT_PUBLIC_MINIMAX_API_KEY')
            setLoading(false)
            return
          }
          // Fallback to rule-based parser
          cmd = parseVoiceCommandFallback(text)
        }
      } else {
        cmd = parseVoiceCommandFallback(text)
      }

      setCommand(cmd)

      // Execute the command
      const res = autoReschedule(cmd, db.db.tasks, db.db.events)
      setResult(res)

      // Apply changes to DB
      const sug = applyRescheduleResult(
        res,
        db.db.tasks,
        db.db.events,
        db.createTask,
        db.createEvent,
        db.updateTask,
        db.deleteTask,
        db.updateEvent,
        db.deleteEvent
      )
      setSuggestion(sug)

      // Track undo
      if (res.changes.length > 0) {
        const undoEntry: UndoEntry = {
          timestamp: Date.now(),
          description: `${cmd.action}: ${cmd.title}`,
          reverse: () => {
            // Revert each change
            for (const change of res.changes) {
              if (change.action === 'created' && db.db.tasks[change.taskId]) {
                db.deleteTask(change.taskId)
              } else if (change.action === 'rescheduled' && db.db.tasks[change.taskId]) {
                db.updateTask(change.taskId, {
                  dueDate: change.oldDate || null,
                  dueTime: change.oldTime || null
                })
              }
            }
          }
        }
        setUndoStack(prev => [undoEntry, ...prev].slice(0, 20))
      }
    } catch (err: any) {
      setError(`处理失败: ${err.message}`)
    } finally {
      setLoading(false)
    }
  }

  function toggleListening() {
    if (!recognitionRef.current || !supported) {
      setError('当前浏览器不支持语音识别，请使用 Chrome 或 Safari')
      return
    }
    setError(null); setTranscript(''); setCommand(null); setResult(null); setSuggestion(null)
    try {
      if (listening) recognitionRef.current.stop()
      else recognitionRef.current.start()
      setListening(!listening)
    } catch {
      setListening(false)
    }
  }

  function handleUndo(index: number) {
    const entry = undoStack[index]
    entry.reverse()
    setUndoStack(prev => prev.filter((_, i) => i !== index))
    setShowUndoPanel(false)
    setSuggestion({ type: 'info', message: `已撤销: ${entry.description}` })
  }

  function handleUndoLatest() {
    if (undoStack.length > 0) handleUndo(0)
  }

  function dismissAll() {
    setCommand(null); setResult(null); setSuggestion(null); setTranscript(''); setError(null)
  }

  const hasContent = listening || loading || command || result || suggestion || error || transcript || apiKeyMissing

  return (
    <div className="relative">
      {/* AI Mode Toggle */}
      <div className="flex items-center gap-2 mb-2">
        <button
          onClick={() => setAIMode(!aiMode)}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
            aiMode
              ? 'bg-gradient-to-r from-purple-500 to-indigo-500 text-white shadow-lg'
              : 'glass text-[var(--text-secondary)] hover:bg-white/10'
          }`}
        >
          <Zap size={12} />
          AI {aiMode ? '开' : '关'}
        </button>
        {undoStack.length > 0 && (
          <button
            onClick={() => setShowUndoPanel(!showUndoPanel)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium glass text-[var(--text-secondary)] hover:bg-white/10 transition-all"
          >
            <Undo2 size={12} />
            撤销 ({undoStack.length})
          </button>
        )}
      </div>

      {/* Mic button */}
      <button
        onClick={toggleListening}
        className={`p-3 rounded-2xl glass-card transition-all ${
          listening
            ? 'bg-red-500 text-white animate-pulse ring-2 ring-red-300'
            : 'hover:bg-[var(--glass-bg)] hover:scale-105'
        }`}
        title={listening ? '点击停止' : '语音输入（AI模式）'}
      >
        {supported ? <Mic size={20} /> : <MicOff size={20} />}
      </button>

      {/* Undo panel */}
      {showUndoPanel && undoStack.length > 0 && (
        <div className="absolute left-0 top-full mt-2 w-72 glass-card rounded-2xl p-3 z-50 shadow-xl">
          <div className="text-xs font-medium mb-2 text-[var(--text-secondary)]">操作历史</div>
          <div className="space-y-1.5 max-h-48 overflow-y-auto">
            {undoStack.map((entry, i) => (
              <div key={i} className="flex items-center gap-2">
                <span className="text-xs text-[var(--text-secondary)] flex-1 truncate">{entry.description}</span>
                <button
                  onClick={() => handleUndo(i)}
                  className="text-xs px-2 py-1 rounded-lg glass hover:bg-white/20"
                >
                  撤销
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Result panel */}
      {hasContent && (
        <div className="absolute left-0 top-full mt-2 w-80 glass-card rounded-2xl p-4 z-50 shadow-xl">
          {/* Loading */}
          {loading && (
            <div className="flex items-center gap-2">
              <RefreshCw size={16} className="animate-spin text-purple-400" />
              <span className="text-sm">AI 解析中...</span>
            </div>
          )}

          {/* Listening indicator */}
          {listening && (
            <div className="flex items-center gap-2 mb-3">
              <div className="w-2.5 h-2.5 bg-red-500 rounded-full animate-pulse" />
              <span className="text-sm font-medium">正在听...</span>
              <button onClick={toggleListening} className="ml-auto p-1 hover:bg-white/20 rounded">
                <X size={14} />
              </button>
            </div>
          )}

          {/* Error */}
          {error && (
            <div className="flex items-start gap-2 mb-2">
              <AlertCircle size={14} className="text-red-400 mt-0.5 shrink-0" />
              <span className="text-sm text-red-400">{error}</span>
            </div>
          )}

          {/* API key missing warning */}
          {apiKeyMissing && (
            <div className="flex items-start gap-2 mb-2">
              <AlertCircle size={14} className="text-yellow-400 mt-0.5 shrink-0" />
              <div className="text-sm text-yellow-300">
                MiniMax API key 未配置。<br />
                请在项目根目录创建 <code className="text-xs bg-white/10 px-1 rounded">.env.local</code> 写入：<br />
                <code className="text-xs bg-white/10 px-1 rounded">NEXT_PUBLIC_MINIMAX_API_KEY=你的key</code>
              </div>
            </div>
          )}

          {/* Transcript */}
          {transcript && !loading && (
            <div className="text-xs text-[var(--text-secondary)] mb-2">
              <span className="opacity-60">识别：</span>{transcript}
            </div>
          )}

          {/* AI Parsed Command */}
          {command && !loading && (
            <div className="mb-3">
              <div className="text-xs font-medium text-purple-400 mb-1.5">AI 解析结果：</div>
              <div className="bg-white/5 rounded-xl p-2.5 space-y-1 text-xs">
                <div><span className="text-[var(--text-secondary)]">操作：</span>
                  <span className="text-red-300 font-medium">
                    {command.action === 'reschedule' ? '📅 重排' :
                     command.action === 'schedule' ? '🆕 新建' :
                     command.action === 'cancel' ? '❌ 取消' :
                     command.action === 'query' ? '🔍 查询' : command.action}
                  </span>
                </div>
                <div><span className="text-[var(--text-secondary)]">标题：</span>{command.title}</div>
                {command.date && <div><span className="text-[var(--text-secondary)]">日期：</span>{command.date}</div>}
                {command.time && <div><span className="text-[var(--text-secondary)]">时间：</span>{command.time}</div>}
                {command.duration && <div><span className="text-[var(--text-secondary)]">时长：</span>{command.duration}</div>}
                {command.targetProject && <div><span className="text-[var(--text-secondary)]">项目：</span>{command.targetProject}</div>}
              </div>
            </div>
          )}

          {/* Result Changes */}
          {result && result.changes.length > 0 && !loading && (
            <div className="mb-3">
              <div className="text-xs font-medium text-green-400 mb-1.5">执行变更：</div>
              <div className="space-y-1.5">
                {result.changes.map((change, i) => (
                  <div key={i} className="text-xs bg-white/5 rounded-lg p-2">
                    <div className="font-medium">{change.taskTitle}</div>
                    <div className="text-[var(--text-secondary)] mt-0.5">
                      {change.action === 'created' && <span className="text-green-400">🆕 创建</span>}
                      {change.action === 'rescheduled' && (
                        <span>
                          {change.oldDate && <span>{change.oldDate}{change.oldTime && ` ${change.oldTime}`}</span>}
                          <span className="mx-1">→</span>
                          <span className="text-yellow-300">{change.newDate}{change.newTime && ` ${change.newTime}`}</span>
                        </span>
                      )}
                      {change.action === 'cancelled' && <span className="text-red-400">❌ 已取消</span>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Conflicts */}
          {result && result.conflicts.length > 0 && !loading && (
            <div className="mb-3">
              <div className="text-xs font-medium text-yellow-400 mb-1.5 flex items-center gap-1">
                <AlertCircle size={11} /> 冲突提醒：
              </div>
              <div className="space-y-1">
                {result.conflicts.map((c, i) => (
                  <div key={i} className="text-xs bg-yellow-500/10 rounded-lg px-2 py-1 text-yellow-200">
                    ⚠️ 与「{c.title}」时间冲突
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Suggestion message */}
          {suggestion && !loading && (
            <div className={`text-sm rounded-xl p-3 mb-2 ${
              suggestion.type === 'success' ? 'bg-green-500/15 text-green-300' :
              suggestion.type === 'warning' ? 'bg-yellow-500/15 text-yellow-300' :
              'bg-blue-500/15 text-blue-300'
            }`}>
              {suggestion.message}
            </div>
          )}

          {/* Action buttons */}
          {suggestion && !loading && undoStack.length > 0 && (
            <div className="flex gap-2">
              <button
                onClick={handleUndoLatest}
                className="flex-1 py-2 rounded-xl glass text-sm hover:bg-white/20 flex items-center justify-center gap-1"
              >
                <Undo2 size={13} /> 撤销
              </button>
              <button
                onClick={dismissAll}
                className="flex-1 py-2 rounded-xl bg-[var(--accent)] text-white text-sm hover:opacity-90 flex items-center justify-center gap-1"
              >
                <Check size={13} /> 完成
              </button>
            </div>
          )}

          {/* Close button */}
          <button
            onClick={dismissAll}
            className="absolute top-2 right-2 p-1.5 hover:bg-white/20 rounded-lg text-[var(--text-secondary)]"
          >
            <X size={14} />
          </button>
        </div>
      )}
    </div>
  )
}
