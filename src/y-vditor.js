/**
 * @module y-vditor
 * 
 * Bindings for Vditor editor with Yjs. This module follows the YJS binding pattern
 * similar to y-prosemirror, y-codemirror, and y-quill.
 * 
 * @example
 * import Vditor from 'vditor'
 * import * as Y from 'yjs'
 * import { WebsocketProvider } from '@y/websocket' // or 'y-websocket' for older versions
 * import { VditorBinding } from 'y-vditor'
 * 
 * const ydoc = new Y.Doc()
 * const provider = new WebsocketProvider('wss://demos.yjs.dev', 'my-room', ydoc)
 * const ytext = ydoc.getText('vditor')
 * 
 * const vditor = new Vditor('editor', {
 *   mode: 'ir',
 *   after() {
 *     const binding = new VditorBinding(ytext, vditor, provider.awareness)
 *   }
 * })
 */

import DiffMatchPatch from 'diff-match-patch'

// For browser builds, Y will be available globally
// For Node/module builds, it should be imported by the user
const Y = typeof window !== 'undefined' && window.Y ? window.Y : null

/**
 * A binding that binds a Vditor editor to a Y.Text type.
 * 
 * This binding follows the standard YJS binding pattern:
 * - Takes Y.Text as the source of truth
 * - Takes the editor instance
 * - Optionally takes Awareness for cursor/selection tracking
 * - Handles bidirectional synchronization
 * - Provides destroy() for cleanup
 */
export class VditorBinding {
  /**
   * @param {Y.Text} ytext - The shared Y.Text instance
   * @param {any} vditor - The Vditor editor instance
   * @param {any} [awareness] - Optional awareness instance for cursor/selection tracking
   * @param {object} [options] - Additional options
   * @param {HTMLElement} [options.overlayElement] - DOM element for rendering remote cursors
   * @param {HTMLElement} [options.editorWrapElement] - Wrapper element for coordinate calculations
   */
  constructor (ytext, vditor, awareness, { overlayElement, editorWrapElement } = {}) {
    // Validate inputs following YJS binding pattern
    // Check if ytext has the Y.Text methods (duck typing for compatibility)
    if (!ytext || typeof ytext.insert !== 'function' || typeof ytext.delete !== 'function' || typeof ytext.observe !== 'function') {
      throw new Error('VditorBinding requires a Y.Text instance')
    }

    if (!vditor || !vditor.vditor) {
      throw new Error('VditorBinding requires a valid Vditor instance')
    }

    // Check for IR mode - this binding only supports IR mode
    const mode = vditor.vditor.options?.mode
    if (mode !== 'ir') {
      throw new Error(
        `VditorBinding only supports IR mode. Current mode: ${mode}. ` +
        'Please initialize Vditor with { mode: "ir" }'
      )
    }

    // Validate IR element is available
    if (!vditor.vditor.ir || !vditor.vditor.ir.element) {
      throw new Error('VditorBinding requires Vditor to be initialized with IR mode and IR element available')
    }

    // Store core references (following y-prosemirror pattern)
    this.ytext = ytext
    this.vditor = vditor
    this.awareness = awareness || null
    this._awareness = awareness // Store for internal use

    // Options
    this.overlayElement = overlayElement || null
    this.editorWrapElement = editorWrapElement || null

    // State flags
    this._mux = createMutex() // Prevent infinite update loops
    this._isDestroyed = false
    this._isSynced = false
    this._composing = false

    // Track last synchronized state
    this._lastValue = ''

    // DiffMatchPatch for efficient synchronization
    this._dmp = new DiffMatchPatch()
    this._dmp.Diff_Timeout = 0.5
    this._dmp.Diff_EditCost = 4

    // Event handler storage
    this._handlers = new Map()
    this._intervals = []

    // Bind methods
    this._ytextObserver = this._ytextObserver.bind(this)
    this._onInput = this._onInput.bind(this)
    this._onCompositionStart = this._onCompositionStart.bind(this)
    this._onCompositionEnd = this._onCompositionEnd.bind(this)
    this._onKeyDown = this._onKeyDown.bind(this)
    this._onSelectionChange = throttle(this._onSelectionChange.bind(this), 40)
    this._onScroll = this._onScroll.bind(this)
    this._onResize = this._onResize.bind(this)
    this._onAwarenessChange = this._onAwarenessChange.bind(this)

    // Initialize
    this._connect()
  }

  /**
   * Connect the binding - set up observers and event listeners
   * @private
   */
  _connect () {
    if (this._isDestroyed) return

    const root = this.vditor.vditor.ir.element

    // Observe Y.Text changes
    this.ytext.observe(this._ytextObserver)

    // Editor event listeners
    root.addEventListener('input', this._onInput)
    root.addEventListener('compositionstart', this._onCompositionStart)
    root.addEventListener('compositionend', this._onCompositionEnd)
    root.addEventListener('keydown', this._onKeyDown)
    this._handlers.set('input', { element: root, handler: this._onInput })
    this._handlers.set('compositionstart', { element: root, handler: this._onCompositionStart })
    this._handlers.set('compositionend', { element: root, handler: this._onCompositionEnd })
    this._handlers.set('keydown', { element: root, handler: this._onKeyDown })

    // Selection tracking
    document.addEventListener('selectionchange', this._onSelectionChange)
    this._handlers.set('selectionchange', { element: document, handler: this._onSelectionChange })

    // Awareness and overlay rendering (if provided)
    if (this.awareness && this.overlayElement) {
      this.awareness.on('change', this._onAwarenessChange)

      root.addEventListener('scroll', this._onScroll, true)
      this._handlers.set('scroll', { element: root, handler: this._onScroll, capture: true })

      window.addEventListener('resize', this._onResize)
      this._handlers.set('resize', { element: window, handler: this._onResize })

      // Periodic repaint for safety
      const repaintInterval = setInterval(() => this._renderCursors(), 800)
      this._intervals.push(repaintInterval)
    }

    // Initial sync from Y.Text to editor
    this._updateEditorFromYText()
  }

  /**
   * Y.Text observer - called when Y.Text changes
   * @private
   */
  _ytextObserver (event, transaction) {
    if (this._isDestroyed) return
    // Ignore changes we made ourselves
    if (transaction.local) return

    this._mux(() => {
      this._updateEditorFromYText()
    })
  }

  /**
   * Update editor content from Y.Text
   * @private
   * @param {boolean} [forceUpdate=false] - Force update even if content is the same
   */
  _updateEditorFromYText (forceUpdate = false) {
    if (this._isDestroyed) return

    let remote = this.ytext.toString()
    remote = remote.replace(/\r\n/g, '\n')

    let current = this.vditor.getValue()
    current = current.replace(/\r\n/g, '\n')

    if (remote === current && !forceUpdate) {
      this._lastValue = remote
      return
    }

    // Process remote content to handle blank lines
    let processedRemote = remote
    processedRemote = processedRemote.replace(/\n\n\n+/g, (match) => {
      const numNewlines = match.length
      let result = '\n\n'
      for (let i = 0; i < numNewlines - 2; i++) {
        result += '\u200B\n\n'
      }
      return result
    })

    // --- Preserve cursor/selection and batch awareness ---
    const root = this.vditor.vditor.ir.element
    const sel = window.getSelection()
    let anchorInfo = null
    let focusInfo = null
    let awarenessSuppressed = false
    if (sel && sel.rangeCount > 0 && root.contains(sel.anchorNode) && root.contains(sel.focusNode)) {
      anchorInfo = pointToPathOffset(root, sel.anchorNode, sel.anchorOffset)
      focusInfo = pointToPathOffset(root, sel.focusNode, sel.focusOffset)
    }

    // Suppress awareness updates if possible
    if (this.awareness && typeof this.awareness.setLocalStateField === 'function') {
      // Set a flag to suppress local awareness updates
      this._suppressAwareness = true
      awarenessSuppressed = true
    }

    try {
      this.vditor.setValue(processedRemote)
      this._lastValue = remote
      this._isSynced = true

      // --- Restore cursor/selection and re-enable awareness ---
      if (anchorInfo && focusInfo) {
        setTimeout(() => {
          try {
            const newRoot = this.vditor.vditor.ir.element
            const anchorNode = pathToNode(newRoot, anchorInfo.path)
            const focusNode = pathToNode(newRoot, focusInfo.path)
            // Validate nodes exist and are still in DOM
            if (anchorNode && focusNode && newRoot.contains(anchorNode) && newRoot.contains(focusNode)) {
              const range = document.createRange()
              try {
                range.setStart(anchorNode, clampOffset(anchorNode, anchorInfo.offset))
                range.setEnd(focusNode, clampOffset(focusNode, focusInfo.offset))
                const selection = window.getSelection()
                if (selection) {
                  selection.removeAllRanges()
                  selection.addRange(range)
                }
              } catch (e) {
                // ignore selection restore errors
              }
            }
          } finally {
            // Always re-enable awareness and broadcast correct cursor
            if (awarenessSuppressed && this.awareness && typeof this.awareness.setLocalStateField === 'function') {
              this._suppressAwareness = false
              // Manually broadcast the correct cursor position
              this._onSelectionChange()
            }
          }
        }, 0)
      }
    } finally {
      // Ensure suppression is always cleared, even if setValue fails
      if (awarenessSuppressed && !anchorInfo) {
        this._suppressAwareness = false
      }
    }

    if (this.overlayElement) {
      this._renderCursors()
    }
  }

  /**
   * Update Y.Text from editor changes
   * @private
   */
  _updateYTextFromEditor () {
    if (this._isDestroyed || this._composing) return

    let next = this.vditor.getValue()
    next = next.replace(/\r\n/g, '\n')

    const prev = this._lastValue

    if (prev === next) return

    // Use diff-match-patch for efficient updates
    const diffs = this._dmp.diff_main(prev, next)
    this._dmp.diff_cleanupEfficiency(diffs)

    // Apply diffs to Y.Text
    this._mux(() => {
      const doc = /** @type {Y.Doc} */ (this.ytext.doc)
      doc.transact(() => {
        let cursor = 0
                for (const [op, chunk] of diffs) {
          if (op === 0) {
            cursor += chunk.length
          } else if (op === -1) {
            this.ytext.delete(cursor, chunk.length)
          } else if (op === 1) {
            this.ytext.insert(cursor, chunk)
            cursor += chunk.length
          }
        }
      })
    })

    this._lastValue = next
  }

  // ========== Event Handlers ==========

  /**
   * @private
   */
  _onInput () {
    this._updateYTextFromEditor()
  }

  /**
   * @private
   */
  _onCompositionStart () {
    this._composing = true
  }

  /**
   * @private
   */
  _onCompositionEnd () {
    this._composing = false
    this._updateYTextFromEditor()
  }

  /**
   * Handle keydown - preserve blank lines
   * @private
   */
  _onKeyDown (e) {
    if (e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return

    const root = this.vditor.vditor.ir.element

    setTimeout(() => {
      const sel = window.getSelection()
      if (!sel || sel.rangeCount === 0) return

      const range = sel.getRangeAt(0)
      const container = range.startContainer

      let para = container.nodeType === Node.ELEMENT_NODE
        ? container
        : container.parentElement

      while (para && para !== root && !para.hasAttribute('data-block')) {
        para = para.parentElement
      }

      if (para && para !== root) {
        const text = para.textContent || ''
        if (text.trim() === '' && !text.includes('\u200B')) {
          const zwsp = document.createTextNode('\u200B')
          if (para.firstChild) {
            para.insertBefore(zwsp, para.firstChild)
          } else {
            para.appendChild(zwsp)
          }

          const newRange = document.createRange()
          newRange.setStartAfter(zwsp)
          newRange.collapse(true)
          sel.removeAllRanges()
          sel.addRange(newRange)

          this._updateYTextFromEditor()
        }
      }
    }, 20)
  }

  /**
   * Handle selection changes - broadcast cursor position
   * @private
   */
  _onSelectionChange () {
    if (this._isDestroyed || !this.awareness) return

    // Suppress awareness update if batching is active
    if (this._suppressAwareness) return

    const root = this.vditor.vditor.ir.element

    if (!root.contains(document.activeElement)) {
      this.awareness.setLocalStateField('cursor', null)
      return
    }

    const sel = window.getSelection()
    if (!sel || sel.rangeCount === 0) {
      this.awareness.setLocalStateField('cursor', null)
      return
    }

    const anchorInfo = pointToPathOffset(root, sel.anchorNode, sel.anchorOffset)
    const focusInfo = pointToPathOffset(root, sel.focusNode, sel.focusOffset)

    if (!anchorInfo || !focusInfo) return

    const isAtStart = anchorInfo.path?.length === 2 &&
                      anchorInfo.offset === 0 &&
                      focusInfo.path?.length === 2 &&
                      focusInfo.offset === 0

    if (isAtStart && !document.hasFocus()) {
      this.awareness.setLocalStateField('cursor', null)
      return
    }

    this.awareness.setLocalStateField('cursor', {
      anchor: anchorInfo,
      head: focusInfo,
      ts: Date.now()
    })
  }

  /**
   * @private
   */
  _onScroll () {
    this._renderCursors()
  }

  /**
   * @private
   */
  _onResize () {
    this._renderCursors()
  }

  /**
   * @private
   */
  _onAwarenessChange () {
    this._renderCursors()
  }

  /**
   * Render remote cursors and selections
   * @private
   */
  _renderCursors () {
    if (!this.overlayElement || !this.awareness || this._isDestroyed) return

    this.overlayElement.innerHTML = ''

    const root = this.vditor.vditor.ir.element
    const editorWrapRect = this.editorWrapElement
      ? this.editorWrapElement.getBoundingClientRect()
      : root.getBoundingClientRect()

    const states = Array.from(this.awareness.getStates().entries())

    for (const [clientId, state] of states) {
      if (!state || !state.user || !state.cursor) continue
      if (clientId === this.awareness.clientID) continue

      const color = state.user.color || '#3b82f6'
      const name = state.user.name || 'user'
      const { anchor, head } = state.cursor

      // Skip stale cursors
      if (state.cursor.ts && (Date.now() - state.cursor.ts > 5000)) continue

      const aNode = pathToNode(root, anchor?.path)
      const hNode = pathToNode(root, head?.path)

      if (!aNode || !hNode) continue

      let aTarget = aNode
      let aOff = anchor.offset
      let hTarget = hNode
      let hOff = head.offset

      if (aNode.nodeType === Node.ELEMENT_NODE) {
        const textNode = firstTextNode(aNode)
        if (textNode) {
          aTarget = textNode
          aOff = Math.min(aOff, textNode.textContent.length)
        } else {
          aTarget = aNode
          aOff = 0
        }
      }

      if (hNode.nodeType === Node.ELEMENT_NODE) {
        const textNode = firstTextNode(hNode)
        if (textNode) {
          hTarget = textNode
          hOff = Math.min(hOff, textNode.textContent.length)
        } else {
          hTarget = hNode
          hOff = 0
        }
      }

      aOff = clampOffset(aTarget, aOff)
      hOff = clampOffset(hTarget, hOff)

      const rng = document.createRange()
      let cmp = 0

      try {
        cmp = compareDomPosition(aTarget, aOff, hTarget, hOff)
        if (cmp <= 0) {
          rng.setStart(aTarget, aOff)
          rng.setEnd(hTarget, hOff)
        } else {
          rng.setStart(hTarget, hOff)
          rng.setEnd(aTarget, aOff)
        }
      } catch (err) {
        continue
      }

      if (rng.collapsed) {
        let rect = firstNonZeroRect(rng) || rng.getBoundingClientRect()

        if (!rect || (rect.width === 0 && rect.height === 0)) {
          const container = rng.startContainer
          if (container.nodeType === Node.ELEMENT_NODE) {
            rect = container.getBoundingClientRect()
          } else if (container.parentElement) {
            rect = container.parentElement.getBoundingClientRect()
          }
        }

        if (!rect || (rect.width === 0 && rect.height === 0)) continue

        const { x, y } = toOverlayXY(rect, editorWrapRect, root)
        addCaret(this.overlayElement, x, y, color, name)
      } else {
        const rects = Array.from(rng.getClientRects())
        if (rects.length === 0) {
          const rect = rng.getBoundingClientRect()
          if (rect) addHighlightRect(this.overlayElement, rect, editorWrapRect, root, color)
        } else {
          rects.forEach(r => addHighlightRect(this.overlayElement, r, editorWrapRect, root, color))
        }

        const endRect = (cmp <= 0 ? lastNonZeroRect(rng) : firstNonZeroRect(rng)) ||
                        rng.getBoundingClientRect()
        if (endRect) {
          const { x, y } = toOverlayXY(endRect, editorWrapRect, root)
          addCaret(this.overlayElement, x, y, color, name)
        }
      }
    }
  }

  // ========== Public API (following YJS binding conventions) ==========

  /**
   * Destroy the binding and clean up all resources.
   * This follows the standard YJS binding pattern.
   */
  destroy () {
    if (this._isDestroyed) return
    this._isDestroyed = true

    // Unobserve Y.Text
    this.ytext.unobserve(this._ytextObserver)

    // Remove all event listeners
    for (const [name, { element, handler, capture }] of this._handlers) {
      element.removeEventListener(name, handler, capture || false)
    }
    this._handlers.clear()

    // Clear intervals
    for (const interval of this._intervals) {
      clearInterval(interval)
    }
    this._intervals = []

    // Clear overlay
    if (this.overlayElement) {
      this.overlayElement.innerHTML = ''
    }

    // Clear references
    this.ytext = null
    this.vditor = null
    this.awareness = null
    this._awareness = null
    this.overlayElement = null
    this.editorWrapElement = null
  }
}

// ========== Helper Functions ==========

/**
 * Create a mutex to prevent infinite update loops
 */
function createMutex () {
  let locked = false
  return (fn) => {
    if (locked) return
    locked = true
    try {
      fn()
    } finally {
      locked = false
    }
  }
}

/**
 * Throttle function execution
 */
function throttle (fn, wait) {
  let last = 0
  let timer = null
  let savedArgs = null
  let savedThis = null

  return function throttled (...args) {
    const now = Date.now()
    const remaining = wait - (now - last)
    savedArgs = args
    savedThis = this

    if (remaining <= 0) {
      clearTimeout(timer)
      timer = null
      last = now
      fn.apply(savedThis, savedArgs)
      savedArgs = savedThis = null
    } else if (!timer) {
      timer = setTimeout(() => {
        last = Date.now()
        timer = null
        fn.apply(savedThis, savedArgs)
        savedArgs = savedThis = null
      }, remaining)
    }
  }
}

// ========== DOM Path Utilities ==========

function pointToPathOffset (root, node, offset) {
  if (!node) return null
  let n = node
  let off = offset ?? 0

  if (n.nodeType !== Node.TEXT_NODE) {
    try {
      const range = document.createRange()
      const maxOffset = n.nodeType === Node.ELEMENT_NODE
        ? n.childNodes.length
        : (n.textContent?.length ?? 0)
      range.setStart(n, Math.max(0, Math.min(off, maxOffset)))
      range.collapse(true)
      n = range.startContainer
      off = range.startOffset
    } catch (err) {
      const leaf = firstTextNode(n)
      if (!leaf) {
        const path = nodeToPath(root, n)
        if (!path) return null
        return { path, offset: 0 }
      }
      n = leaf
      off = Math.min(leaf.textContent.length, off ?? 0)
    }
  }

  if (n.nodeType !== Node.TEXT_NODE) {
    const leaf = firstTextNode(n)
    if (!leaf) {
      const path = nodeToPath(root, n)
      if (!path) return null
      return { path, offset: 0 }
    }
    n = leaf
    off = Math.min(off ?? 0, leaf.textContent.length)
  }

  const path = nodeToPath(root, n)
  if (!path) return null
  return { path, offset: off }
}

function nodeToPath (root, target) {
  const path = []
  let n = target
  while (n && n !== root) {
    const p = n.parentNode
    if (!p) return null
    const idx = Array.prototype.indexOf.call(p.childNodes, n)
    path.push(idx)
    n = p
  }
  if (n !== root) return null
  path.push(0)
  path.reverse()
  path[0] = -1
  return path
}

function pathToNode (root, path) {
  if (!Array.isArray(path) || path.length === 0) return null
  let n = root
  for (let i = 1; i < path.length; i++) {
    const idx = path[i]
    if (!n?.childNodes || idx < 0 || idx >= n.childNodes.length) return null
    n = n.childNodes[idx]
  }
  return n
}

function firstTextNode (el) {
  if (!el) return null
  const it = document.createNodeIterator(el, NodeFilter.SHOW_TEXT, null)
  return it.nextNode()
}

function clampOffset (node, off) {
  const max = node.nodeType === Node.TEXT_NODE
    ? node.textContent.length
    : (node.childNodes?.length ?? 0)
  return Math.max(0, Math.min(off ?? 0, max))
}

function compareDomPosition (aNode, aOff, bNode, bOff) {
  if (aNode === bNode) return aOff - bOff
  const pos = aNode.compareDocumentPosition(bNode)
  if (pos & Node.DOCUMENT_POSITION_FOLLOWING) return -1
  if (pos & Node.DOCUMENT_POSITION_PRECEDING) return 1
  return 0
}

// ========== Overlay Rendering Utilities ==========

function addCaret (overlay, x, y, color, name) {
  const caret = document.createElement('div')
  caret.className = 'remote-caret'
  caret.style.left = `${x}px`
  caret.style.top = `${y}px`
  caret.style.background = color

  const label = document.createElement('div')
  label.className = 'remote-label'
  label.style.left = `${x + 3}px`
  label.style.top = `${y}px`
  label.style.background = color
  label.textContent = name

  overlay.appendChild(caret)
  overlay.appendChild(label)
}

function addHighlightRect (overlay, r, rootRect, root, color) {
  if (!r || (r.width === 0 && r.height === 0)) return
  const { x, y } = toOverlayXY(r, rootRect, root)
  const hl = document.createElement('div')
  hl.className = 'remote-sel'
  hl.style.left = `${x}px`
  hl.style.top = `${y}px`
  hl.style.width = `${r.width}px`
  hl.style.height = `${r.height}px`
  hl.style.background = color
  overlay.appendChild(hl)
}

function toOverlayXY (rect, editorWrapRect, rootEl) {
  return {
    x: rect.left - editorWrapRect.left + rootEl.scrollLeft,
    y: rect.top - editorWrapRect.top + rootEl.scrollTop
  }
}

function firstNonZeroRect (range) {
  const rects = range.getClientRects()
  for (const r of rects) if (r.width || r.height) return r
  return null
}

function lastNonZeroRect (range) {
  const rects = range.getClientRects()
  for (let i = rects.length - 1; i >= 0; i--) {
    const r = rects[i]
    if (r.width || r.height) return r
  }
  return null
}
