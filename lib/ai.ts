'use client'

import { Task, CalendarEvent, MindMap, MindMapNode } from './types'

const MINIMAX_API_KEY = process.env.NEXT_PUBLIC_MINIMAX_API_KEY || ''
const MINIMAX_BASE_URL = 'https://api.minimax.chat'
const MINIMAX_MODEL = 'MiniMax-Text-01'

export interface AICommand {
  action: 'reschedule' | 'schedule' | 'update' | 'query' | 'cancel'
  title: string
  date?: string
  time?: string
  duration?: string
  priority?: 'high' | 'medium' | 'low'
  targetProject?: string
  affectedItems?: string[]
  reason?: string
}

export interface AISuggestion {
  type: 'info' | 'warning' | 'success'
  message: string
  changes?: {
    taskId: string
    taskTitle: string
    oldDate?: string
    newDate?: string
    oldTime?: string
    newTime?: string
  }[]
}

export async function parseVoiceCommand(text: string): Promise<AICommand> {
  if (!MINIMAX_API_KEY) {
    throw new Error('MiniMax API key not configured. Set NEXT_PUBLIC_MINIMAX_API_KEY in .env.local')
  }

  const systemPrompt = `你是一个日程和脑图任务调度助手。用户会用自然语言描述日程安排或变更。

当用户说：
- "A项目截止日期提前到明天下午六点" → {action: "reschedule", title: "A项目", date: "明天下午六点", targetProject: "A项目"}
- "我明天要花一整天完成A项目的内容" → {action: "schedule", title: "完成A项目内容", date: "明天", duration: "1天", targetProject: "A项目"}
- "把周三的会议改到周五下午三点" → {action: "reschedule", title: "会议", date: "周五下午三点", affectedItems: ["周三的会议"]}
- "帮我查一下明天的日程" → {action: "query", date: "明天"}
- "取消明天下午的A项目任务" → {action: "cancel", title: "A项目", date: "明天下午"}

请从用户输入中提取：
- action: reschedule(重排)|schedule(新建日程)|update(更新)|query(查询)|cancel(取消)
- title: 任务/项目名称
- date: 日期时间描述（转成 YYYY-MM-DD HH:MM 格式），可以用"今天"、"明天"、"本周X"、"下周一"等自然语言
- time: 具体时间（HH:MM）
- duration: 持续时长，如"1天"、"2小时"、"半天"
- priority: high|medium|low
- targetProject: 关联的项目名称
- affectedItems: 受影响的其他任务（用于变更说明）
- reason: 变更原因（如果有）

只返回JSON对象，不要有其他文字。用中文回复。`

  try {
    const response = await fetch(`${MINIMAX_BASE_URL}/v1/text/chatcompletion_v2`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${MINIMAX_API_KEY}`
      },
      body: JSON.stringify({
        model: MINIMAX_MODEL,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: text }
        ],
        temperature: 0.3,
        max_tokens: 512
      })
    })

    if (!response.ok) {
      const err = await response.text()
      throw new Error(`MiniMax API error ${response.status}: ${err}`)
    }

    const data = await response.json()
    const reply = data.choices?.[0]?.message?.content?.trim() || ''

    // Try to parse JSON from the response
    let jsonStr = reply
    // Handle markdown code blocks
    const jsonMatch = reply.match(/```(?:json)?\s*([\s\S]+?)\s*```/)
    if (jsonMatch) jsonStr = jsonMatch[1]
    // Try to find first { and last }
    const firstBrace = jsonStr.indexOf('{')
    const lastBrace = jsonStr.lastIndexOf('}')
    if (firstBrace !== -1 && lastBrace !== -1) {
      jsonStr = jsonStr.substring(firstBrace, lastBrace + 1)
    }

    const parsed = JSON.parse(jsonStr) as AICommand
    return parsed
  } catch (err) {
    console.error('[AI] parseVoiceCommand error:', err)
    throw err
  }
}

// Fallback simple parser when AI fails
export function parseVoiceCommandFallback(text: string): AICommand {
  const t = text.trim()
  const now = new Date()
  let date: string | undefined
  let time: string | undefined
  let duration: string | undefined
  let action: AICommand['action'] = 'schedule'
  let title = t

  // Detect action
  if (/提前|改到|调整|重排/i.test(t)) action = 'reschedule'
  else if (/取消|删掉|删除/i.test(t)) action = 'cancel'
  else if (/查询|查看|有什么|有.*安排/i.test(t)) action = 'query'

  // Time extraction
  const hourMatch = t.match(/([下午夜凌晨]?)([0-9零一二两三四五六七八九十]+)点/)
  if (hourMatch) {
    let hour = hourMatch[2]
    const cnToNum: Record<string, string> = {
      '零': '0', '一': '1', '二': '2', '两': '2', '三': '3', '四': '4',
      '五': '5', '六': '6', '七': '7', '八': '8', '九': '9', '十': '10'
    }
    if (cnToNum[hour]) hour = cnToNum[hour]
    else if (hour === '十') hour = '10'

    const prefix = hourMatch[1]
    if (prefix === '下午' || prefix === '夜') {
      const h = parseInt(hour)
      if (!isNaN(h) && h < 12) hour = String(h + 12)
    } else if (prefix === '凌晨') {
      const h = parseInt(hour)
      if (!isNaN(h) && h < 6) hour = String(h + 4) // 4am default for early hours
    }

    time = `${hour.padStart(2, '0')}:00`
    title = title.replace(hourMatch[0], '').trim()
  }

  // Duration
  const durMatch = t.match(/一整天|半天|([0-9]+)天|([0-9]+)小时/)
  if (durMatch) {
    if (durMatch[0] === '一整天') duration = '1天'
    else if (durMatch[0] === '半天') duration = '0.5天'
    else if (durMatch[1]) duration = `${durMatch[1]}天`
    else if (durMatch[2]) duration = `${durMatch[2]}小时`
    title = title.replace(durMatch[0], '').trim()
  }

  // Date extraction
  if (t.includes('明天')) {
    const d = new Date(now); d.setDate(d.getDate() + 1)
    date = d.toISOString().split('T')[0]
    title = title.replace('明天', '').trim()
  } else if (t.includes('今天')) {
    date = now.toISOString().split('T')[0]
    title = title.replace('今天', '').trim()
  } else if (t.includes('下周一')) {
    const d = new Date(now); const day = d.getDay(); const diff = day === 0 ? 1 : 8 - day; d.setDate(d.getDate() + diff); date = d.toISOString().split('T')[0]
    title = title.replace('下周一', '').trim()
  } else if (t.includes('周一')) {
    const d = new Date(now); const day = d.getDay(); const diff = day === 0 ? 1 : 8 - day; d.setDate(d.getDate() + diff); date = d.toISOString().split('T')[0]
    title = title.replace('周一', '').trim()
  } else if (t.includes('周三')) {
    const d = new Date(now); const day = d.getDay(); const diff = day === 0 ? 3 : (day <= 3 ? 8 - day + 3 : 3 - day + 7); d.setDate(d.getDate() + diff); date = d.toISOString().split('T')[0]
    title = title.replace('周三', '').trim()
  } else if (t.includes('周五')) {
    const d = new Date(now); const day = d.getDay(); const diff = day === 0 ? 5 : (day <= 5 ? 8 - day + 5 : 5 - day + 7); d.setDate(d.getDate() + diff); date = d.toISOString().split('T')[0]
    title = title.replace('周五', '').trim()
  } else if (t.includes('本周')) {
    date = now.toISOString().split('T')[0]
  }

  // Extract project name (simple heuristics)
  const projectMatch = title.match(/([A-Za-z0-9\u4e00-\u9fa5]+)项目/)
  const targetProject = projectMatch ? projectMatch[1] : undefined

  // Clean up title
  title = title.replace(/几点要开|几点开|要开|开个|开会/gi, '').trim()
  if (!title) title = '新建事件'

  return { action, title, date, time, duration, targetProject }
}
