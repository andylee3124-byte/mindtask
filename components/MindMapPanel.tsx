'use client'

import React, { useState, useRef, useCallback, useEffect } from 'react'
import { Plus, Trash2, GitBranch, Check, Palette, Edit3, FileDown } from 'lucide-react'
import { useDB } from '@/lib/db'
import { MindMapNode, MindMap } from '@/lib/types'
import { toPng } from 'html-to-image'
import JSZip from 'jszip'

const NODE_COLORS = [
  { name: '紫', bg: 'from-purple-500 to-indigo-500' },
  { name: '蓝', bg: 'from-blue-500 to-cyan-500' },
  { name: '绿', bg: 'from-green-500 to-emerald-500' },
  { name: '黄', bg: 'from-yellow-500 to-orange-500' },
  { name: '红', bg: 'from-red-500 to-pink-500' },
  { name: '灰', bg: 'from-gray-500 to-slate-500' },
]

const DEFAULT_COLOR = 'from-purple-500 to-indigo-500'
const DEFAULT_CHILD_COLOR = 'from-blue-500 to-cyan-500'

type DragState = {
  nodeId: string
  startX: number
  startY: number
  nodeStartX: number
  nodeStartY: number
} | null

type DropTarget = {
  nodeId: string
  x: number
  y: number
} | null

// ============================================================
// XMind-Style Tree Layout Algorithm
// All children grow RIGHT, vertically stacked, uniform spacing
// ============================================================

const LAYOUT_HORIZONTAL_STEP = 200   // horizontal distance per level
const LAYOUT_VERTICAL_SPACING = 60   // vertical gap between siblings
const LAYOUT_LEAF_HEIGHT = 60       // minimum height for leaf node slot

/** Compute total vertical space needed for a node's entire subtree */
function computeSubtreeHeight(nodes: Record<string, MindMapNode>, nodeId: string): number {
  const node = nodes[nodeId]
  if (!node || node.children.length === 0) return LAYOUT_LEAF_HEIGHT
  let total = 0
  for (let i = 0; i < node.children.length; i++) {
    total += computeSubtreeHeight(nodes, node.children[i])
    if (i < node.children.length - 1) total += LAYOUT_VERTICAL_SPACING
  }
  return Math.max(LAYOUT_LEAF_HEIGHT, total)
}

/**
 * Assign (x, y) positions to ALL nodes in the tree using XMind-style layout.
 * Root goes on far left, children grow to the right (or left if side='left').
 * siblings are vertically stacked with uniform spacing.
 * Each subtree height = sum of children heights + spacing.
 */
function layoutTree(
  nodes: Record<string, MindMapNode>,
  rootId: string,
  canvasHeight: number
): Record<string, MindMapNode> {
  const result: Record<string, MindMapNode> = {}

  function assignPositions(nodeId: string, x: number, topY: number, direction: 'left' | 'right'): void {
    const node = nodes[nodeId]
    if (!node) return

    const subtreeH = computeSubtreeHeight(nodes, nodeId)
    const nodeY = topY + subtreeH / 2
    const actualX = direction === 'left' ? x - LAYOUT_HORIZONTAL_STEP : x + LAYOUT_HORIZONTAL_STEP

    result[nodeId] = { ...node, x: actualX, y: nodeY }

    if (node.children.length === 0) return

    // Children inherit parent's direction, unless they have their own side set
    const childDirection = node.side || direction

    let childY = topY
    for (let i = 0; i < node.children.length; i++) {
      const childId = node.children[i]
      const childNode = nodes[childId]
      if (!childNode) continue
      const childSubtreeH = computeSubtreeHeight(nodes, childId)
      // Child's direction: explicit side overrides parent direction
      const childDir = childNode.side || childDirection
      assignPositions(childId, actualX, childY, childDir)
      childY += childSubtreeH + LAYOUT_VERTICAL_SPACING
    }
  }

  const root = nodes[rootId]
  if (!root) return result

  // Root: far left, vertically centered on canvas
  const rootX = 160
  const rootY = canvasHeight / 2
  result[rootId] = { ...root, x: rootX, y: rootY }

  // Assign all descendants
  // First child determines the overall layout direction
  if (root.children.length > 0) {
    const firstChildId = root.children[0]
    const firstChild = nodes[firstChildId]
    // If first child is on the left side (x < rootX), use left direction for that branch
    const firstChildDirection: 'left' | 'right' = firstChild && firstChild.x !== undefined && firstChild.x < rootX ? 'left' : 'right'

    let childY = rootY - computeSubtreeHeight(nodes, rootId) / 2
    for (let i = 0; i < root.children.length; i++) {
      const childId = root.children[i]
      const childNode = nodes[childId]
      if (!childNode) continue
      const childSubtreeH = computeSubtreeHeight(nodes, childId)
      // Each branch uses the direction determined by its first child's position
      const childDir = childNode.side || (i === 0 ? firstChildDirection : firstChildDirection)
      assignPositions(childId, rootX, childY, childDir)
      childY += childSubtreeH + LAYOUT_VERTICAL_SPACING
    }
  }

  return result
}

/** Apply layout to entire mindmap and persist */
function applyAutoLayout(
  active: MindMap,
  updateMindMap: (id: string, updates: Partial<MindMap>) => void,
  canvasHeight: number
) {
  const laidOut = layoutTree(active.nodes, active.rootId, canvasHeight)
  updateMindMap(active.id, { nodes: laidOut })
}

// ============================================================
// MindMapPanel
// ============================================================

export function MindMapPanel() {
  const { db, createMindMap, updateMindMap, createTask } = useDB()
  const [activeId, setActiveId] = useState<string | null>(null)
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null)
  const [editText, setEditText] = useState('')
  const [selectedNode, setSelectedNode] = useState<string | null>(null)
  const [contextMenu, setContextMenu] = useState<{ nodeId: string; x: number; y: number } | null>(null)
  const [colorMenu, setColorMenu] = useState<{ nodeId: string; x: number; y: number } | null>(null)
  const [editingMindmapId, setEditingMindmapId] = useState<string | null>(null)
  const [editingMindmapTitle, setEditingMindmapTitle] = useState('')
  const [importZoneOpen, setImportZoneOpen] = useState(false)
  const [dragState, setDragState] = useState<DragState>(null)
  const [dropTarget, setDropTarget] = useState<DropTarget>(null)
  const [contextNode, setContextNode] = useState<MindMapNode | null>(null)
  const [newEditNode, setNewEditNode] = useState<string | null>(null)


  const canvasRef = useRef<HTMLDivElement>(null)
  const canvasContentRef = useRef<HTMLDivElement>(null)
  const editInputRef = useRef<HTMLInputElement>(null)

  // Canvas pan & zoom state
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [scale, setScale] = useState(1)
  const isPanning = useRef(false)
  const panStart = useRef({ x: 0, y: 0 })

  const mindmaps = Object.values(db.mindmaps)
  const active = activeId ? db.mindmaps[activeId] : null

  // Focus input when editing starts, using RAF to ensure DOM is updated
  useEffect(() => {
    if (newEditNode && editInputRef.current) {
      requestAnimationFrame(() => {
        editInputRef.current?.focus()
        editInputRef.current?.select()
      })
      setNewEditNode(null)
    }
  }, [newEditNode])

  useEffect(() => {
    if (editingNodeId && editInputRef.current) {
      requestAnimationFrame(() => {
        editInputRef.current?.focus()
        if (editText) {
          const len = editText.length
          editInputRef.current?.setSelectionRange(len, len)
        }
      })
    }
  }, [editingNodeId])

  // Global keyboard handler
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!active) return

      // Skip if focus is in an input/textarea
      const target = e.target as HTMLElement
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return
      if (editingNodeId) return

      // Typing starts editing
      if (selectedNode && e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault()
        const node = active.nodes[selectedNode]
        if (node) {
          setEditingNodeId(selectedNode)
          setEditText(e.key)
          setNewEditNode(selectedNode)
        }
        return
      }

      // Enter or Tab on selected node starts editing
      if (selectedNode && (e.key === 'Enter' || e.key === 'Tab')) {
        e.preventDefault()
        const node = active.nodes[selectedNode]
        if (node) {
          setEditingNodeId(selectedNode)
          setEditText(node.text)
          setNewEditNode(selectedNode)
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [active, editingNodeId, selectedNode])

  // Canvas pan: right-click drag to move the board
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const onContextMenu = (e: MouseEvent) => e.preventDefault()
    canvas.addEventListener('contextmenu', onContextMenu)
    return () => canvas.removeEventListener('contextmenu', onContextMenu)
  }, [])

  useEffect(() => {
    const handleMouseDown = (e: MouseEvent) => {
      if (e.button === 2 && active) {
        isPanning.current = true
        panStart.current = { x: e.clientX - pan.x, y: e.clientY - pan.y }
        e.preventDefault()
      }
    }
    const handleMouseMove = (e: MouseEvent) => {
      if (isPanning.current) {
        setPan({ x: e.clientX - panStart.current.x, y: e.clientY - panStart.current.y })
      }
    }
    const handleMouseUp = () => { isPanning.current = false }
    const handleWheel = (e: WheelEvent) => {
      if (!active) return
      e.preventDefault()
      const delta = e.deltaY > 0 ? 0.9 : 1.1
      setScale(s => Math.min(3, Math.max(0.25, s * delta)))
    }

    window.addEventListener('mousedown', handleMouseDown)
    window.addEventListener('mousemove', handleMouseMove)
    window.addEventListener('mouseup', handleMouseUp)
    canvasRef.current?.addEventListener('wheel', handleWheel, { passive: false })
    return () => {
      window.removeEventListener('mousedown', handleMouseDown)
      window.removeEventListener('mousemove', handleMouseMove)
      window.removeEventListener('mouseup', handleMouseUp)
      canvasRef.current?.removeEventListener('wheel', handleWheel)
    }
  }, [active, pan])

  // Mouse drag + drop for repositioning and reparenting
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!dragState || !active || !canvasRef.current) return

      const dx = e.clientX - dragState.startX
      const dy = e.clientY - dragState.startY

      // Update node position
      updateMindMap(active.id, {
        nodes: {
          ...active.nodes,
          [dragState.nodeId]: {
            ...active.nodes[dragState.nodeId],
            x: dragState.nodeStartX + dx,
            y: dragState.nodeStartY + dy
          }
        }
      })

      // Find drop target: find the nearest node (not self, not descendant) within range
      const draggedNode = active.nodes[dragState.nodeId]
      if (!draggedNode) return

      let closest: { nodeId: string; dist: number } | null = null
      const threshold = 120

      for (const [nid, node] of Object.entries(active.nodes)) {
        if (nid === dragState.nodeId) continue
        // Don't drop onto own descendants
        const isDescendant = draggedNode.children.includes(nid)
        if (isDescendant) continue

        const ndist = Math.sqrt((node.x - (dragState.nodeStartX + dx)) ** 2 + (node.y - (dragState.nodeStartY + dy)) ** 2)
        if (ndist < threshold) {
          if (!closest || ndist < closest.dist) {
            closest = { nodeId: nid, dist: ndist }
          }
        }
      }

      setDropTarget(closest ? { nodeId: closest.nodeId, x: e.clientX, y: e.clientY } : null)
    }

    const handleMouseUp = () => {
      if (dragState && dropTarget && active) {
        const draggedNode = active.nodes[dragState.nodeId]
        const newParent = active.nodes[dropTarget.nodeId]
        if (draggedNode && newParent && dropTarget.nodeId !== draggedNode.parentId) {
          reparentNode(dragState.nodeId, dropTarget.nodeId)
        }
      }
      setDragState(null)
      setDropTarget(null)
    }

    window.addEventListener('mousemove', handleMouseMove)
    window.addEventListener('mouseup', handleMouseUp)
    return () => {
      window.removeEventListener('mousemove', handleMouseMove)
      window.removeEventListener('mouseup', handleMouseUp)
    }
  }, [dragState, dropTarget, active, updateMindMap])

  const reparentNode = (nodeId: string, newParentId: string) => {
    if (!active) return
    const node = active.nodes[nodeId]
    const oldParent = active.nodes[node.parentId!]
    const newParent = active.nodes[newParentId]
    if (!node || !oldParent || !newParent) return

    // Remove from old parent
    const newOldParentChildren = oldParent.children.filter(id => id !== nodeId)

    // Add to new parent
    const newNewParentChildren = [...newParent.children, nodeId]

    const newNodes = {
      ...active.nodes,
      [node.parentId!]: { ...oldParent, children: newOldParentChildren },
      [newParentId]: { ...newParent, children: newNewParentChildren },
      [nodeId]: { ...node, parentId: newParentId }
    }

    updateMindMap(active.id, { nodes: newNodes })
  }

  const handleContextMenu = (e: React.MouseEvent, nodeId: string) => {
    e.preventDefault()
    e.stopPropagation()
    setContextMenu({ nodeId, x: e.clientX, y: e.clientY })
    setSelectedNode(nodeId)
    if (active) setContextNode(active.nodes[nodeId])
  }

  const closeMenus = useCallback(() => {
    setContextMenu(null)
    setColorMenu(null)
  }, [])

  useEffect(() => {
    const handler = () => closeMenus()
    window.addEventListener('click', handler)
    return () => window.removeEventListener('click', handler)
  }, [closeMenus])

  const handleNodeDragStart = (e: React.MouseEvent, nodeId: string) => {
    if (e.button !== 0) return
    e.stopPropagation()
    if (!active || editingNodeId) return
    const node = active.nodes[nodeId]
    if (!node) return
    setDragState({ nodeId, startX: e.clientX, startY: e.clientY, nodeStartX: node.x, nodeStartY: node.y })
  }

  const handleDoubleClick = (e: React.MouseEvent, nodeId: string) => {
    e.stopPropagation()
    if (!active) return
    setEditingNodeId(nodeId)
    setEditText(active.nodes[nodeId].text)
    setSelectedNode(nodeId)
    setNewEditNode(nodeId)
  }

  const handleCanvasDoubleClick = (e: React.MouseEvent) => {
    if (!active || editingNodeId) return
    if ((e.target as HTMLElement).classList.contains('mindmap-canvas') ||
        (e.target as HTMLElement).closest('.mindmap-canvas')) {
      handleAddRootChild()
    }
  }

  const handleAddRootChild = () => {
    createRootChildNode()
  }

  const handleNodeKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      e.stopPropagation()
      const inputEl = e.currentTarget as HTMLInputElement
      const currentText = inputEl.value.trim()
      const currentId = editingNodeId
      if (!currentText || !currentId || !active) return
      const node = active.nodes[currentId]
      if (!node) return
      const now = new Date().toISOString()

      // Compute newId early so we can include it in a single update
      const newId = `${Date.now()}-${Math.random().toString(36).substr(2, 5)}`
      const nodeUpdate = { ...node, text: currentText, updatedAt: now }

      // Determine where to place the new node
      let nodesUpdate: Record<string, any> = {}
      if (node.parentId) {
        // Sibling: insert after current node
        const parent = active.nodes[node.parentId]
        const idx = parent.children.indexOf(currentId)
        const newChildren = [...parent.children.slice(0, idx + 1), newId, ...parent.children.slice(idx + 1)]
        const newChildNode: MindMapNode = {
          id: newId, text: '新节点', parentId: node.parentId, children: [],
          color: node.color || DEFAULT_CHILD_COLOR,
          x: node.x + LAYOUT_HORIZONTAL_STEP,
          y: node.y,
          createdAt: now, updatedAt: now
        }
        nodesUpdate = {
          ...active.nodes,
          [currentId]: nodeUpdate,
          [node.parentId]: { ...parent, children: newChildren },
          [newId]: newChildNode
        }
      } else {
        // Root child: add to root's children
        const root = active.nodes[active.rootId]
        const newChildNode: MindMapNode = {
          id: newId, text: '新节点', parentId: active.rootId, children: [],
          color: DEFAULT_CHILD_COLOR,
          x: root.x + LAYOUT_HORIZONTAL_STEP,
          y: root.y,
          createdAt: now, updatedAt: now
        }
        const updatedRoot = { ...root, children: [...root.children, newId] }
        // Build new nodes object to avoid spread order issues
        const newNodes: Record<string, any> = {}
        for (const key of Object.keys(active.nodes)) {
          newNodes[key] = active.nodes[key]
        }
        newNodes[currentId] = nodeUpdate
        // Don't overwrite currentId with root when currentId === rootId
        if (currentId !== active.rootId) {
          newNodes[active.rootId] = updatedRoot
        }
        newNodes[newId] = newChildNode
        nodesUpdate = newNodes
      }
      // Single atomic update: save text AND create new node, then immediately apply layout
      const h = canvasRef.current?.clientHeight || 600
      const laidOut = layoutTree(nodesUpdate, active.rootId, h)
      updateMindMap(active.id, { nodes: laidOut })

      // Update UI state
      setSelectedNode(newId)
      setEditingNodeId(newId)
      setEditText('')
      setNewEditNode(newId)

    }
    // Don't handle Tab after Enter - Tab is only for creating child nodes (separate from editing text)
    else if (e.key === 'Tab') {
      e.preventDefault()
      e.stopPropagation()

      const currentText = (e.currentTarget as HTMLInputElement).value.trim()
      const currentId = editingNodeId
      if (!currentText || !currentId || !active) return
      const node = active.nodes[currentId]
      if (!node) return

      const newId = `${Date.now()}-${Math.random().toString(36).substr(2, 5)}`
      const now = new Date().toISOString()

      const newChildNode: MindMapNode = {
        id: newId, text: '新节点', parentId: currentId, children: [],
        color: node.color || DEFAULT_CHILD_COLOR,
        x: node.x + LAYOUT_HORIZONTAL_STEP,
        y: node.y,
        createdAt: now, updatedAt: now
      }

      updateMindMap(active.id, {
        nodes: {
          ...active.nodes,
          [currentId]: { ...node, text: currentText, updatedAt: now, children: [...node.children, newId] },
          [newId]: newChildNode
        }
      })
      // Immediately apply layout so the new node appears
      const h = canvasRef.current?.clientHeight || 600
      const nodesWithNew = {
        ...active.nodes,
        [currentId]: { ...node, text: currentText, updatedAt: now, children: [...node.children, newId] },
        [newId]: newChildNode
      }
      const laidOut = layoutTree(nodesWithNew, active.rootId, h)
      updateMindMap(active.id, { nodes: laidOut })

      setSelectedNode(newId)
      setEditingNodeId(newId)
      setEditText('')
      setNewEditNode(newId)

    } else if (e.key === 'Escape') {
      const inputEl = e.currentTarget as HTMLInputElement
      const currentText = inputEl.value.trim()
      const currentId = editingNodeId
      if (currentText && currentId && active) {
        const node = active.nodes[currentId]
        if (node) {
          updateMindMap(active.id, {
            nodes: {
              ...active.nodes,
              [currentId]: { ...node, text: currentText, updatedAt: new Date().toISOString() }
            }
          })
        }
      }
      setEditingNodeId(null)
      setEditText('')
    }
  }

  const doEnter = useCallback(() => {
    if (!editingNodeId || !active) return
    const node = active.nodes[editingNodeId]
    const text = editText.trim()

    // Save current
    if (text) {
      updateMindMap(active.id, {
        nodes: {
          ...active.nodes,
          [editingNodeId]: { ...node, text, updatedAt: new Date().toISOString() }
        }
      })
    }

    // Create sibling or root child
    let newId: string
    if (node.parentId) {
      newId = createSiblingNode(node.parentId, editingNodeId)
    } else {
      newId = createRootChildNode()
    }

    setSelectedNode(newId)
    setEditingNodeId(newId)
    setEditText('')
    setNewEditNode(newId)
  }, [editingNodeId, editText, active])

  const doTab = useCallback(() => {
    if (!selectedNode || !active) return
    const node = active.nodes[selectedNode]
    if (!node) return
    const text = editText.trim()

    // Save current
    if (text && editingNodeId) {
      updateMindMap(active.id, {
        nodes: {
          ...active.nodes,
          [editingNodeId]: { ...node, text, updatedAt: new Date().toISOString() }
        }
      })
    }

    // Create child of selected node
    const newId = createChildNode(selectedNode)

    setSelectedNode(newId)
    setEditingNodeId(newId)
    setEditText('')
    setNewEditNode(newId)
  }, [selectedNode, editText, active])

  const createChildNode = (parentId: string): string => {
    const parent = active!.nodes[parentId]
    const now = new Date().toISOString()
    const newId = `${Date.now()}-${Math.random().toString(36).substr(2, 5)}`
    const isFirstChild = parent.children.length === 0
    // Determine direction: inherit parent's side, or default to 'right'
    const parentSide = parent.side || 'right'
    // If this is the first child of root, check existing children to determine direction
    const effectiveSide = (parentId === active!.rootId && isFirstChild)
      ? 'right' // default new root children to right; user can drag to left manually
      : parentSide
    const xOffset = effectiveSide === 'left' ? -LAYOUT_HORIZONTAL_STEP : LAYOUT_HORIZONTAL_STEP
    const newNode: MindMapNode = {
      id: newId, text: '新节点', parentId, children: [],
      color: parent.color || DEFAULT_CHILD_COLOR,
      x: parent.x + xOffset,
      y: parent.y,
      side: effectiveSide,
      createdAt: now, updatedAt: now
    }

    const nodesUpdate = { ...active!.nodes, [parentId]: { ...parent, children: [...parent.children, newId] }, [newId]: newNode }
    updateMindMap(active!.id, { nodes: nodesUpdate })
    // Immediately compute and apply layout (updateMindMap has already created the node)
    const h = canvasRef.current?.clientHeight || 600
    const laidOut = layoutTree(nodesUpdate, active!.rootId, h)
    updateMindMap(active!.id, { nodes: laidOut })

    return newId
  }

  const createSiblingNode = (parentId: string, afterNodeId: string): string => {
    const parent = active!.nodes[parentId]
    const afterNode = active!.nodes[afterNodeId]
    if (!parent || !afterNode) return ''

    const now = new Date().toISOString()
    const newId = `${Date.now()}-${Math.random().toString(36).substr(2, 5)}`
    const idx = parent.children.indexOf(afterNodeId)
    const newChildren = [...parent.children.slice(0, idx + 1), newId, ...parent.children.slice(idx + 1)]

    const newNode: MindMapNode = {
      id: newId, text: '新节点', parentId, children: [],
      color: afterNode.color || DEFAULT_CHILD_COLOR,
      x: afterNode.x + LAYOUT_HORIZONTAL_STEP,
      y: afterNode.y,
      createdAt: now, updatedAt: now
    }

    updateMindMap(active!.id, {
      nodes: { ...active!.nodes, [parentId]: { ...parent, children: newChildren }, [newId]: newNode }
    })
    // Immediately apply layout so the new node appears
    const h = canvasRef.current?.clientHeight || 600
    const nodesWithNew = { ...active!.nodes, [parentId]: { ...parent, children: newChildren }, [newId]: newNode }
    const laidOut = layoutTree(nodesWithNew, active!.rootId, h)
    updateMindMap(active!.id, { nodes: laidOut })

    return newId
  }

  const handleAutoLayout = () => {
    if (!active || !canvasRef.current) return
    const h = canvasRef.current.clientHeight || 600
    applyAutoLayout(active, updateMindMap, h)
  }

  const createRootChildNode = (): string => {
    const root = active!.nodes[active!.rootId]
    const now = new Date().toISOString()
    const newId = `${Date.now()}-${Math.random().toString(36).substr(2, 5)}`

    const newNode: MindMapNode = {
      id: newId, text: '新节点', parentId: active!.rootId, children: [],
      color: DEFAULT_CHILD_COLOR,
      x: root.x + LAYOUT_HORIZONTAL_STEP,
      y: root.y,
      createdAt: now, updatedAt: now
    }

    updateMindMap(active!.id, {
      nodes: { ...active!.nodes, [active!.rootId]: { ...root, children: [...root.children, newId] }, [newId]: newNode }
    })
    // Immediately apply layout so the new node appears
    const h = canvasRef.current?.clientHeight || 600
    const nodesWithNew = { ...active!.nodes, [active!.rootId]: { ...root, children: [...root.children, newId] }, [newId]: newNode }
    const laidOut = layoutTree(nodesWithNew, active!.rootId, h)
    updateMindMap(active!.id, { nodes: laidOut })

    return newId
  }

  const handleCreateMindMap = () => {
    const mm = createMindMap('新脑图')
    setActiveId(mm.id)
  }

  const handleDeleteNode = (nodeId: string) => {
    if (!active || nodeId === active.rootId) return
    const node = active.nodes[nodeId]

    const toDelete: string[] = []
    const collect = (id: string) => { toDelete.push(id); const n = active.nodes[id]; if (n) n.children.forEach(collect) }
    collect(nodeId)

    const newNodes = { ...active.nodes }
    toDelete.forEach(id => delete newNodes[id])
    if (node.parentId) {
      const parentNode = active.nodes[node.parentId]
      if (parentNode) {
        const newParent = { ...parentNode, children: parentNode.children.filter(id => id !== nodeId) }
        newNodes[node.parentId] = newParent
      }
    }

    updateMindMap(active.id, { nodes: newNodes })
    closeMenus()
    setSelectedNode(null)
    setContextNode(null)
  }

  const handleSetColor = (nodeId: string, color: string) => {
    if (!active) return
    updateMindMap(active.id, {
      nodes: { ...active.nodes, [nodeId]: { ...active.nodes[nodeId], color, updatedAt: new Date().toISOString() } }
    })
    setColorMenu(null)
  }

  const handleConvertToTask = (nodeId: string) => {
    if (!active) return
    const node = active.nodes[nodeId]
    if (node) createTask(node.text)
    closeMenus()
    setSelectedNode(null)
    setContextNode(null)
  }

  // ---- Export functions ----
  const handleExportMarkdown = () => {
    if (!active) return
    const nodes = active.nodes
    const rootId = active.rootId

    const traverse = (nodeId: string, depth: number): string => {
      const node = nodes[nodeId]
      if (!node) return ''
      const indent = '  '.repeat(depth)
      let result = indent + '- ' + node.text + '\n'
      for (const childId of node.children) {
        result += traverse(childId, depth + 1)
      }
      return result
    }

    const content = '# ' + active.title + '\n\n' + traverse(rootId, 0)
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = (active.title || '脑图') + '.md'
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleExportPng = async () => {
    if (!canvasContentRef.current) return
    try {
      const dataUrl = await toPng(canvasContentRef.current, {
        backgroundColor: '#f5f5f7',
        pixelRatio: 2,
      })
      const a = document.createElement('a')
      a.href = dataUrl
      a.download = (active?.title || '脑图') + '.png'
      a.click()
    } catch (err) {
      console.error('PNG export failed:', err)
    }
  }

  // ---- XMind format export/import ----
  // XMind 8+ format: ZIP containing content.json (plus metadata.json)
  // https://党的github.com/xmindltd/xmind-sdk-js/blob/master/src/model/serialization.ts

  const handleExportXMind = () => {
    if (!active) return
    const nodes = active.nodes
    const rootId = active.rootId

    // Build topics recursively (XMind uses 'topics' for children)
    const buildTopic = (nodeId: string): any => {
      const node = nodes[nodeId]
      if (!node) return null
      const topic: any = {
        id: nodeId,
        title: node.text,
        children: {
          'attached': {
            'topics': node.children
              .map(childId => buildTopic(childId))
              .filter(Boolean)
          }
        }
      }
      // Preserve root color as style
      if (node.color) topic['setClass'] = node.color.replace(/from-| to-/g, ' ').trim()
      return topic
    }

    const contentJson = JSON.stringify({
      'sheet': {
        'title': active.title,
        'rootTopic': buildTopic(rootId),
      },
      'revision': 1,
      'creator': { 'name': 'MindTask', 'version': '1.0.0' }
    }, null, 2)

    const metadataJson = JSON.stringify({
      'data': ' sheet/content.json ',
      'content-status': 'draft',
      'creator': { 'name': 'MindTask', 'version': '1.0.0', 'build': '1.0.0' },
      'format': 'xmind8',
    })

    const pomXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<project xmlns="http://maven.apache.org/POM/4.0.0" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 http://maven.apache.org/xsd/project-1.0.0.xsd">
  <modelVersion>4.0.0</modelVersion>
  <artifactId>MindTask</artifactId>
  <version>1.0.0</version>
</project>`

    // Build ZIP using JSZip
    const zip = new JSZip()
    zip.file('content.json', contentJson)
    zip.file('META-INF/manifest.json', metadataJson)
    zip.file('.pom', pomXml)

    zip.generateAsync({ type: 'blob' }).then(zipBlob => {
      const url = URL.createObjectURL(zipBlob)
      const a = document.createElement('a')
      a.href = url
      a.download = (active.title || '脑图') + '.xmind'
      a.click()
      URL.revokeObjectURL(url)
    })
  }

  const handleImportXMind = (file: File) => {
    const reader = new FileReader()
    reader.onload = async (e) => {
      try {
        const arrayBuffer = e.target?.result as ArrayBuffer
        const zip = await JSZip.loadAsync(arrayBuffer)
        const contentFile = await zip.file('content.json')?.async('string')
          || await zip.file('sheet/content.json')?.async('string')
        if (!contentFile) { alert('无效的 XMind 文件'); return }

        const content = JSON.parse(contentFile)

        // Extract sheet root topic
        const sheet = content.sheet || content
        const rootTopic = sheet.rootTopic
        if (!rootTopic) { alert('无效的 XMind 结构'); return }

        const title = sheet.title || '导入脑图'
        const newMindmap = createMindMap(title)
        const mindmapId = newMindmap.id

        // Recursively build nodes
        const nodeMap: Record<string, string> = {}
        const rootNodeId = newMindmap.rootId
        nodeMap[rootTopic.id || 'root'] = rootNodeId

        const updateNode = (xmindId: string, nodeId: string) => {
          const topic = content.topics?.find((t: any) => t.id === xmindId)
          if (!topic) return
          updateMindMap(mindmapId, {
            nodes: {
              ...db.mindmaps[mindmapId].nodes,
              [nodeId]: {
                ...db.mindmaps[mindmapId].nodes[nodeId],
                text: topic.title,
              }
            }
          })
        }

        // Recursively traverse and create child nodes
        const traverse = (parentNodeId: string, xmindChildren: any) => {
          if (!xmindChildren?.attached?.topics) return
          for (const childTopic of xmindChildren.attached.topics) {
            const childNodeId = generateNodeId()
            const childText = childTopic.title || '新节点'
            const childColor = detectNodeColor(childTopic)

            updateMindMap(mindmapId, {
              nodes: {
                ...db.mindmaps[mindmapId].nodes,
                [childNodeId]: {
                  id: childNodeId,
                  text: childText,
                  parentId: parentNodeId,
                  children: [],
                  x: 0, y: 0,
                  color: childColor,
                  createdAt: new Date().toISOString(),
                  updatedAt: new Date().toISOString(),
                }
              }
            })

            // Add to parent's children array
            const parentNode = db.mindmaps[mindmapId].nodes[parentNodeId]
            if (parentNode) {
              updateMindMap(mindmapId, {
                nodes: {
                  ...db.mindmaps[mindmapId].nodes,
                  [parentNodeId]: {
                    ...parentNode,
                    children: [...parentNode.children, childNodeId]
                  }
                }
              })
            }

            nodeMap[childTopic.id] = childNodeId
            traverse(childNodeId, childTopic.children)
          }
        }

        // Start from root
        updateMindMap(mindmapId, {
          nodes: {
            ...db.mindmaps[mindmapId].nodes,
            [rootNodeId]: {
              ...db.mindmaps[mindmapId].nodes[rootNodeId],
              text: rootTopic.title || title,
              color: detectNodeColor(rootTopic),
            }
          }
        })

        traverse(rootNodeId, rootTopic.children)
        setActiveId(mindmapId)

      } catch (err) {
        console.error('XMind import failed:', err)
        alert('导入失败，请检查文件格式')
      }
    }
    reader.readAsArrayBuffer(file)
  }

  const generateNodeId = () => `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`

  // ---- JSON format import ----
  const handleImportJSON = (file: File) => {
    const reader = new FileReader()
    reader.onload = (e) => {
      try {
        const text = e.target?.result as string
        const data = JSON.parse(text)

        // Support two formats:
        // 1. { "mindmaps": { "id": { ... } } } — full DB export
        // 2. { "id": "...", "title": "...", "nodes": { ... } } — direct mindmap
        let mindmapData: any = null
        if (data.mindmaps) {
          const keys = Object.keys(data.mindmaps)
          mindmapData = data.mindmaps[keys[0]]
        } else if (data.id && data.nodes) {
          mindmapData = data
        }

        if (!mindmapData) {
          alert('无效的 JSON 格式，请检查文件内容')
          return
        }

        const title = mindmapData.title || '导入脑图'
        const newMindmap = createMindMap(title)
        const mindmapId = newMindmap.id

        // Replace the auto-generated root node with the imported root
        const nodes: Record<string, MindMapNode> = {}

        // Helper: assign new IDs and rebuild the tree
        const idMap: Record<string, string> = {}

        const importNode = (oldNode: MindMapNode, newParentId: string | null): string => {
          const newId = generateNodeId()
          idMap[oldNode.id] = newId

          const newNode: MindMapNode = {
            id: newId,
            text: oldNode.text || '新节点',
            parentId: newParentId,
            children: [],
            x: oldNode.x ?? 0,
            y: oldNode.y ?? 0,
            color: oldNode.color || DEFAULT_CHILD_COLOR,
            side: oldNode.side,
            collapsed: oldNode.collapsed,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          }
          nodes[newId] = newNode

          // Recursively import children
          if (oldNode.children && oldNode.children.length > 0) {
            for (const childId of oldNode.children) {
              const oldChild = mindmapData.nodes[childId]
              if (!oldChild) continue
              const childNewId = importNode(oldChild, newId)
              nodes[newId].children.push(childNewId)
            }
          }

          return newId
        }

        const rootOldId = mindmapData.rootId || Object.keys(mindmapData.nodes)[0]
        const oldRoot = mindmapData.nodes[rootOldId]
        if (!oldRoot) {
          alert('无效的脑图数据：找不到根节点')
          return
        }

        importNode(oldRoot, null)

        // Update mindmap with imported nodes
        updateMindMap(mindmapId, {
          nodes,
          rootId: idMap[rootOldId] || Object.keys(nodes)[0],
        })

        setActiveId(mindmapId)
      } catch (err) {
        console.error('JSON import failed:', err)
        alert('导入失败，请检查文件格式')
      }
    }
    reader.readAsText(file)
  }

  const detectNodeColor = (topic: any): string => {
    const cls = topic['setClass'] || ''
    if (cls.includes('purple')) return 'from-purple-500 to-indigo-500'
    if (cls.includes('blue')) return 'from-blue-500 to-cyan-500'
    if (cls.includes('green')) return 'from-green-500 to-emerald-500'
    if (cls.includes('yellow') || cls.includes('orange')) return 'from-yellow-500 to-orange-500'
    if (cls.includes('red') || cls.includes('pink')) return 'from-red-500 to-pink-500'
    return DEFAULT_CHILD_COLOR
  }

  const handleCanvasClick = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).classList.contains('mindmap-canvas') ||
        (e.target as HTMLElement).closest('.mindmap-canvas')) {
      setSelectedNode(null)
      setEditingNodeId(null)
    }
  }

  const renderConnections = () => {
    if (!active) return null
    const lines: React.ReactNode[] = []

    const drawConn = (nodeId: string) => {
      const node = active.nodes[nodeId]
      if (!node || !node.parentId) return
      const parent = active.nodes[node.parentId]
      if (!parent) return

      const dx = node.x - parent.x
      const dy = node.y - parent.y
      const dist = Math.sqrt(dx * dx + dy * dy)
      if (dist < 1) return

      const off = 50
      const sx = parent.x + (dx / dist) * off
      const sy = parent.y + (dy / dist) * off
      const ex = node.x - (dx / dist) * off
      const ey = node.y - (dy / dist) * off

      // Bezier control point offset based on direction
      const midX = (sx + ex) / 2
      const midY = (sy + ey) / 2
      const parentChildren = parent.children
      const childIndex = parentChildren.indexOf(nodeId)
      const totalChildren = parentChildren.length

      let cpX: number, cpY: number
      if (totalChildren <= 2) {
        // 1-2 children: very gentle curve, like }
        cpX = midX + (childIndex === 0 ? -15 : 15)
        cpY = midY
      } else {
        // 3+ children: top half slightly up, bottom half slightly down, gentle }
        const half = totalChildren / 2
        const curveStrength = Math.min(25, dist * 0.08)
        if (childIndex < half) {
          cpX = midX
          cpY = Math.min(sy, ey) - curveStrength
        } else {
          cpX = midX
          cpY = Math.max(sy, ey) + curveStrength
        }
      }

      lines.push(
        <path
          key={`${parent.id}-${node.id}`}
          d={`M ${sx} ${sy} Q ${cpX} ${cpY} ${ex} ${ey}`}
          stroke="rgba(148,163,184,0.5)"
          strokeWidth="2.5"
          fill="none"
          strokeLinecap="round"
        />
      )
      node.children.forEach(drawConn)
    }

    if (active.rootId) active.nodes[active.rootId].children.forEach(drawConn)
    return <svg className="absolute inset-0 w-full h-full pointer-events-none" style={{ zIndex: 0 }}>{lines}</svg>
  }

  const renderNode = (nodeId: string): React.ReactNode => {
    if (!active) return null
    const node = active.nodes[nodeId]
    if (!node) return null

    const isEditing = editingNodeId === nodeId
    const isRoot = nodeId === active.rootId
    const isSelected = selectedNode === nodeId
    const gradient = node.color || (isRoot ? DEFAULT_COLOR : DEFAULT_CHILD_COLOR)
    const isDropTarget = dropTarget?.nodeId === nodeId && dragState?.nodeId !== nodeId

    return (
      <div
        key={nodeId}
        className={`absolute transform -translate-x-1/2 -translate-y-1/2 cursor-move select-none transition-all ${isSelected && !isEditing ? 'z-20' : 'z-10'}`}
        style={{ left: node.x, top: node.y, zIndex: isRoot ? 50 : isSelected ? 30 : 10 }}
        onMouseDown={(e) => handleNodeDragStart(e, nodeId)}
        onDoubleClick={(e) => handleDoubleClick(e, nodeId)}
        onContextMenu={(e) => handleContextMenu(e, nodeId)}
      >
        {/* Drop indicator ring */}
        {isDropTarget && (
          <div className="absolute inset-0 rounded-2xl border-4 border-dashed border-blue-400 bg-blue-400/10 -m-2 animate-pulse" />
        )}

        <div
          className={`
            relative px-5 py-3 rounded-2xl backdrop-blur-xl transition-all duration-150
            bg-gradient-to-br ${gradient}
            ${isRoot ? 'text-white font-bold text-base shadow-xl ring-4 ring-white/20 min-w-[140px] text-center' : 'shadow-lg hover:shadow-xl'}
            ${isSelected && !isRoot ? 'ring-2 ring-blue-400' : ''}
            ${dragState?.nodeId === nodeId ? 'opacity-70 scale-95' : ''}
          `}
        >
          {isEditing ? (
            <input
              ref={editInputRef}
              value={editText}
              onChange={e => setEditText(e.target.value)}
              onBlur={() => { if (editText.trim()) handleNodeTextChange(nodeId, editText.trim()); setEditingNodeId(null); setEditText('') }}
              onKeyDown={handleNodeKeyDown}
              className={`w-full bg-transparent outline-none text-center min-w-[100px] ${isRoot ? 'text-white placeholder-white/60' : 'text-gray-800 dark:text-white text-sm'}`}
              onClick={e => e.stopPropagation()}
              placeholder="输入文字..."
            />
          ) : (
            <span className="block text-center text-sm whitespace-pre-wrap">{node.text}</span>
          )}
        </div>
      </div>
    )
  }

  const handleNodeTextChange = (nodeId: string, text: string) => {
    if (!active) return
    updateMindMap(active.id, {
      nodes: { ...active.nodes, [nodeId]: { ...active.nodes[nodeId], text, updatedAt: new Date().toISOString() } }
    })
  }

  const renderColorMenu = () => {
    if (!colorMenu || !active) return null
    const node = active.nodes[colorMenu.nodeId]
    if (!node) return null

    return (
      <div
        className="fixed z-[200] glass-card rounded-2xl p-4 shadow-2xl"
        style={{ left: colorMenu.x, top: colorMenu.y }}
        onClick={e => e.stopPropagation()}
      >
        <div className="text-xs text-[var(--text-secondary)] mb-2 font-medium">选择颜色</div>
        <div className="grid grid-cols-3 gap-3">
          {NODE_COLORS.map(c => (
            <button
              key={c.name}
              onClick={() => handleSetColor(colorMenu.nodeId, c.bg)}
              className={`w-12 h-12 rounded-xl bg-gradient-to-br ${c.bg} hover:scale-110 hover:shadow-lg transition-all border-2 border-transparent ${node.color === c.bg ? 'border-white shadow-lg scale-110' : ''}`}
              title={c.name}
            />
          ))}
        </div>
      </div>
    )
  }

  const renderContextMenu = () => {
    if (!contextMenu || !active || !contextNode) return null
    const { x, y } = contextMenu
    const isRoot = contextNode.id === active.rootId

    // Flip menu up if near bottom of viewport
    const menuHeight = 220
    const menuWidth = 200
    const flipUp = y + menuHeight > window.innerHeight - 20
    const flipLeft = x + menuWidth > window.innerWidth - 20

    return (
      <div
        className="fixed z-[200] glass-card rounded-2xl shadow-2xl py-2 min-w-[180px] overflow-hidden"
        style={{
          left: flipLeft ? Math.max(10, x - menuWidth) : x,
          top: flipUp ? Math.max(10, y - menuHeight) : y,
        }}
        onClick={e => e.stopPropagation()}
      >
        <button onClick={() => {
          const id = createChildNode(contextNode.id)
          setSelectedNode(id)
          setEditingNodeId(id)
          setEditText('')
          setNewEditNode(id)
          closeMenus()
        }} className="w-full px-4 py-2.5 text-sm text-left hover:bg-white/20 flex items-center gap-2">
          <Plus size={14} /> 添加子节点
        </button>
        <button onClick={() => { setColorMenu({ nodeId: contextNode.id, x, y }) }} className="w-full px-4 py-2.5 text-sm text-left hover:bg-white/20 flex items-center gap-2">
          <Palette size={14} /> 设置颜色
        </button>
        {!isRoot && (
          <>
            <button onClick={() => { setEditingNodeId(contextNode.id); setEditText(contextNode.text); setNewEditNode(contextNode.id); closeMenus() }} className="w-full px-4 py-2.5 text-sm text-left hover:bg-white/20 flex items-center gap-2">
              <Edit3 size={14} /> 编辑文字
            </button>
            <div className="h-px bg-white/10 my-1" />
            <button onClick={() => handleConvertToTask(contextNode.id)} className="w-full px-4 py-2.5 text-sm text-left hover:bg-white/20 flex items-center gap-2 text-green-400">
              <Check size={14} /> 转为任务
            </button>
            <button onClick={() => { handleDeleteNode(contextNode.id); closeMenus() }} className="w-full px-4 py-2.5 text-sm text-left hover:bg-white/20 flex items-center gap-2 text-red-400">
              <Trash2 size={14} /> 删除节点
            </button>
          </>
        )}
      </div>
    )
  }

  return (
    <div className="h-full flex relative">
      <aside className="w-64 border-r border-[var(--border)] p-4 overflow-y-auto glass flex-shrink-0">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-[var(--text-secondary)]">脑图列表</h2>
          <button onClick={handleCreateMindMap} className="p-2 rounded-xl bg-[var(--accent)] text-white hover:opacity-90 transition-all" title="新建脑图">
            <Plus size={18} />
          </button>
        </div>
        <div className="space-y-2">
          {mindmaps.map(mm => {
            const isEditing = editingMindmapId === mm.id
            return (
              <div key={mm.id} className={`p-3 rounded-xl cursor-pointer text-sm transition-all ${activeId === mm.id ? 'bg-[var(--accent)] text-white shadow-lg' : 'glass-card hover:bg-[var(--glass-bg)]'}`}
                onClick={() => { setActiveId(mm.id); setSelectedNode(null); setEditingNodeId(null) }}
                onDoubleClick={() => { setEditingMindmapId(mm.id); setEditingMindmapTitle(mm.title) }}
              >
                {isEditing ? (
                  <input
                    className="w-full bg-transparent outline-none text-inherit font-medium"
                    value={editingMindmapTitle}
                    onChange={e => setEditingMindmapTitle(e.target.value)}
                    onBlur={() => { if (editingMindmapTitle.trim()) updateMindMap(mm.id, { title: editingMindmapTitle.trim() }); setEditingMindmapId(null) }}
                    onKeyDown={e => { if (e.key === 'Enter') { if (editingMindmapTitle.trim()) updateMindMap(mm.id, { title: editingMindmapTitle.trim() }); setEditingMindmapId(null) }; if (e.key === 'Escape') setEditingMindmapId(null) }}
                    onClick={e => e.stopPropagation()}
                    autoFocus
                  />
                ) : (
                  <span className="truncate block font-medium">{mm.title}</span>
                )}
                {!isEditing && <span className="text-xs opacity-60 mt-1 block">{Object.keys(mm.nodes).length} 节点</span>}
              </div>
            )
          })}
          {mindmaps.length === 0 && (
            <div className="text-center py-16 text-[var(--text-secondary)]">
              <GitBranch size={40} className="mx-auto mb-3 opacity-30" />
              <p className="text-sm">暂无脑图</p>
              <p className="text-xs mt-1 opacity-60">点击上方 + 创建</p>
            </div>
          )}
        </div>

        {/* Export + Import section - always visible at bottom */}
        <div className="mt-4 pt-4 border-t border-[var(--border)]">
          <div className="flex items-center gap-1 mb-2">
            {active && (
              <>
                <button onClick={handleExportMarkdown} className="flex-1 py-2 rounded-xl glass-card hover:bg-[var(--glass-bg)] transition-all text-xs text-[var(--text-secondary)] font-medium" title="导出 Markdown">
                  MD
                </button>
                <button onClick={handleExportPng} className="flex-1 py-2 rounded-xl glass-card hover:bg-[var(--glass-bg)] transition-all text-xs text-[var(--text-secondary)] font-medium" title="导出 PNG">
                  PNG
                </button>
                <button onClick={handleExportXMind} className="flex-1 py-2 rounded-xl glass-card hover:bg-[var(--glass-bg)] transition-all text-xs text-[var(--text-secondary)] font-medium" title="导出 XMind">
                  XMind
                </button>
              </>
            )}
          </div>
          <label className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl glass-card hover:bg-[var(--glass-bg)] transition-all text-sm text-[var(--text-secondary)] cursor-pointer font-medium">
            <FileDown size={14} />
            导入 XMind
            <input type="file" accept=".xmind" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) handleImportXMind(f); e.target.value = '' }} />
          </label>
          <label className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl glass-card hover:bg-[var(--glass-bg)] transition-all text-sm text-[var(--text-secondary)] cursor-pointer font-medium">
            <FileDown size={14} />
            导入 JSON
            <input type="file" accept=".json" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) handleImportJSON(f); e.target.value = '' }} />
          </label>
        </div>
      </aside>

      <div
        ref={canvasRef}
        className="mindmap-canvas flex-1 overflow-hidden relative"
        style={{ backgroundImage: 'radial-gradient(circle, var(--border) 1px, transparent 1px)', backgroundSize: '32px 32px', cursor: isPanning.current ? 'grabbing' : (dragState ? 'grabbing' : 'default') }}
        onClick={handleCanvasClick}
        onDoubleClick={handleCanvasDoubleClick}
        onMouseDown={e => {
          if (e.button === 0 && e.target === canvasRef.current) setSelectedNode(null)
        }}
      >
        {active && (
          <div
            ref={canvasContentRef}
            className="absolute inset-0 pointer-events-none"
            style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${scale})`, transformOrigin: '0 0' }}
          >
            <div className="pointer-events-auto">
              {renderConnections()}
              {Object.keys(active.nodes).map(nodeId => renderNode(nodeId))}
            </div>
          </div>
        )}
        {!active && (
          <div className="h-full flex items-center justify-center text-[var(--text-secondary)]">
            <div className="text-center">
              <GitBranch size={52} className="mx-auto mb-4 opacity-15" />
              <p className="text-base">选择一个脑图开始</p>
              <p className="text-sm mt-2 opacity-60">或创建新的脑图</p>
            </div>
          </div>
        )}
      </div>

      {renderContextMenu()}
      {renderColorMenu()}

      {active && (
        <div className="absolute bottom-4 right-4 glass-card rounded-xl px-4 py-2.5 text-xs text-[var(--text-secondary)] flex items-center gap-4">
          <span><kbd className="font-mono bg-white/20 px-1.5 py-0.5 rounded">打字</kbd> 编辑</span>
          <span><kbd className="font-mono bg-white/20 px-1.5 py-0.5 rounded">Tab</kbd> 子节点</span>
          <span><kbd className="font-mono bg-white/20 px-1.5 py-0.5 rounded">Enter</kbd> 同级</span>
          <span><kbd className="font-mono bg-white/20 px-1.5 py-0.5 rounded">拖拽</kbd> 改父子</span>
          <button onClick={handleAutoLayout} className="ml-2 px-2 py-1 rounded bg-[var(--accent)] text-white hover:opacity-90 transition-all text-xs font-medium">整理布局</button>
        </div>
      )}
    </div>
  )
}