import * as Y from 'yjs';
import { WebsocketProvider } from 'y-websocket';
import DiffMatchPatch from 'diff-match-patch';

/**
 * VditorYjsBinding - A modular class that binds Vditor editor with Yjs for collaborative editing
 * 
 * @example
 * const binding = new VditorYjsBinding(vditorInstance, {
 *   room: 'my-room',
 *   wsUrl: 'wss://demos.yjs.dev',
 *   user: { name: 'User1', color: '#3b82f6' },
 *   defaultContent: '# Hello World',
 *   onStatusChange: (status, color) => console.log(status)
 * });
 * 
 * // Later, to clean up:
 * binding.destroy();
 */
export class VditorYjsBinding {
	constructor(vditorInstance, options = {}) {
		// Validate Vditor instance
		if (!vditorInstance || !vditorInstance.vditor) {
			throw new Error('Invalid Vditor instance provided');
		}

		// Store Vditor instance
		this.vditor = vditorInstance;
		
		// Configuration options
		this.options = {
			room: options.room || 'default-room',
			wsUrl: options.wsUrl || 'wss://demos.yjs.dev',
			user: options.user || { 
				name: 'guest-' + Math.floor(Math.random() * 1000), 
				color: this._randomColor() 
			},
			defaultContent: options.defaultContent || '# Hello, Collaborative Editing 👋\n\nStart typing...',
			onStatusChange: options.onStatusChange || null,
			overlayElement: options.overlayElement || null,
			editorWrapElement: options.editorWrapElement || null,
			...options
		};

		// Initialize YJS
		this.doc = new Y.Doc();
		this.ytext = this.doc.getText('markdown');
		this.provider = new WebsocketProvider(this.options.wsUrl, this.options.room, this.doc);
		this.awareness = this.provider.awareness;

		// State management
		this.isSynced = false;
		this.initialHydrated = false;
		this.docInitialized = false;
		this.applyingRemote = false;
		this.composing = false;
		this.lastLocal = '';
		this.paintQueued = false;
		this.pushTimer = null;

		// DiffMatchPatch instance for efficient text synchronization
		this.dmp = new DiffMatchPatch();
		this.dmp.Diff_Timeout = 0.5;
		this.dmp.Diff_EditCost = 4;

		// Event handlers storage (for cleanup)
		this.handlers = {
			input: null,
			compositionstart: null,
			compositionend: null,
			keydown: null,
			selectionchange: null,
			scroll: null,
			resize: null
		};

		// Periodic repaint interval
		this.repaintInterval = null;

		// Initialize the binding
		this._initialize();
	}

	/**
	 * Initialize the YJS binding
	 * @private
	 */
	_initialize() {
		// Set user awareness
		this.awareness.setLocalState({ user: this.options.user });

		// Setup provider event listeners
		this._setupProviderListeners();

		// Setup editor event listeners
		this._setupEditorListeners();

		// Setup YJS observers
		this._setupYjsObservers();

		// Setup awareness listeners
		this._setupAwarenessListeners();

		// Initial hydration
		this._hydrateFromYText();
	}

	/**
	 * Setup provider status listeners
	 * @private
	 */
	_setupProviderListeners() {
		this.provider.on('status', (e) => {
			let status, color;
			if (e.status === 'connected') {
				status = 'connected';
				color = '#3fb950';
			} else if (e.status === 'connecting') {
				status = 'connecting…';
				color = '#d29922';
			} else {
				status = 'disconnected';
				color = '#f85149';
			}

			if (this.options.onStatusChange) {
				this.options.onStatusChange(status, color);
			}
		});

		this.provider.on('sync', (synced) => {
			this.isSynced = synced;
			if (synced) {
				this._hydrateFromYText();
			}
		});
	}

	/**
	 * Setup editor event listeners
	 * @private
	 */
	_setupEditorListeners() {
		const root = this.vditor.vditor.ir.element;

		// Input handler
		this.handlers.input = () => this._schedulePush();
		root.addEventListener('input', this.handlers.input);

		// Composition handlers
		this.handlers.compositionstart = () => { this.composing = true; };
		this.handlers.compositionend = () => { 
			this.composing = false; 
			this._schedulePush(); 
		};
		root.addEventListener('compositionstart', this.handlers.compositionstart);
		root.addEventListener('compositionend', this.handlers.compositionend);

		// Keydown handler for preserving blank lines
		this.handlers.keydown = (e) => this._handleKeydown(e, root);
		root.addEventListener('keydown', this.handlers.keydown);

		// Selection change handler
		this.handlers.selectionchange = this._throttle(() => this._handleSelectionChange(root), 40);
		document.addEventListener('selectionchange', this.handlers.selectionchange);

		// Scroll handler for overlay repainting
		if (this.options.overlayElement) {
			this.handlers.scroll = () => this._queuePaint();
			root.addEventListener('scroll', this.handlers.scroll, true);

			// Window resize handler
			this.handlers.resize = () => this._queuePaint();
			window.addEventListener('resize', this.handlers.resize);

			// Periodic safety repaint
			this.repaintInterval = setInterval(() => this._queuePaint(), 800);
		}
	}

	/**
	 * Setup YJS text observers
	 * @private
	 */
	_setupYjsObservers() {
		this.ytext.observe(() => {
			this._hydrateFromYText();
		});
	}

	/**
	 * Setup awareness change listeners
	 * @private
	 */
	_setupAwarenessListeners() {
		if (this.options.overlayElement) {
			this.awareness.on('change', () => this._queuePaint());
		}
	}

	/**
	 * Handle keydown events for blank line preservation
	 * @private
	 */
	_handleKeydown(e, root) {
		if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
			setTimeout(() => {
				const sel = window.getSelection();
				if (sel && sel.rangeCount > 0) {
					const range = sel.getRangeAt(0);
					const container = range.startContainer;
					
					let para = container.nodeType === Node.ELEMENT_NODE 
						? container 
						: container.parentElement;
					
					while (para && para !== root && !para.hasAttribute('data-block')) {
						para = para.parentElement;
					}
					
					if (para && para !== root) {
						const text = para.textContent || '';
						if (text.trim() === '' && !text.includes('\u200B')) {
							const zwsp = document.createTextNode('\u200B');
							if (para.firstChild) {
								para.insertBefore(zwsp, para.firstChild);
							} else {
								para.appendChild(zwsp);
							}
							const newRange = document.createRange();
							newRange.setStartAfter(zwsp);
							newRange.collapse(true);
							sel.removeAllRanges();
							sel.addRange(newRange);
							this._schedulePush();
						}
					}
				}
			}, 20);
		}
	}

	/**
	 * Handle selection changes and broadcast to awareness
	 * @private
	 */
	_handleSelectionChange(root) {
		if (!root.contains(document.activeElement)) {
			this.awareness.setLocalStateField('cursor', null);
			return;
		}
		
		const sel = window.getSelection();
		if (!sel || sel.rangeCount === 0) {
			this.awareness.setLocalStateField('cursor', null);
			return;
		}

		const anchorInfo = this._pointToPathOffset(root, sel.anchorNode, sel.anchorOffset);
		const focusInfo = this._pointToPathOffset(root, sel.focusNode, sel.focusOffset);
		
		if (!anchorInfo || !focusInfo) {
			return;
		}
		
		const isAtStart = anchorInfo.path?.length === 2 && 
		                  anchorInfo.offset === 0 && 
		                  focusInfo.path?.length === 2 && 
		                  focusInfo.offset === 0;
		
		if (isAtStart && !document.hasFocus()) {
			this.awareness.setLocalStateField('cursor', null);
			return;
		}
		
		const mdSelection = typeof this.vditor.getSelection === 'function' 
			? this.vditor.getSelection() 
			: null;

		this.awareness.setLocalStateField('cursor', {
			anchor: anchorInfo,
			head: focusInfo,
			markdown: mdSelection ? { start: mdSelection.start, end: mdSelection.end } : null,
			ts: Date.now()
		});
	}

	/**
	 * Schedule a push of local changes to YJS
	 * @private
	 */
	_schedulePush() {
		if (this.applyingRemote || this.composing) return;
		if (this.pushTimer) cancelAnimationFrame(this.pushTimer);
		this.pushTimer = requestAnimationFrame(() => this._applyLocalChangeToYText());
	}

	/**
	 * Hydrate editor from YJS text
	 * @private
	 */
	_hydrateFromYText() {
		if (!this.vditor) return;
		
		this.applyingRemote = true;
		let remote = this.ytext.toString();
		remote = remote.replace(/\r\n/g, '\n');
		
		if (this.isSynced && !remote && !this.docInitialized) {
			this.docInitialized = true;
			this.doc.transact(() => {
				this.ytext.insert(0, this.options.defaultContent);
			});
			this.vditor.setValue(this.options.defaultContent);
			this.lastLocal = this.options.defaultContent;
			this.applyingRemote = false;
			this.initialHydrated = true;
			this._queuePaint();
			return;
		}

		if (remote) {
			this.docInitialized = true;
			let current = this.vditor.getValue();
			current = current.replace(/\r\n/g, '\n');
			
			if (remote !== current) {
				let processedRemote = remote;
				processedRemote = processedRemote.replace(/\n\n\n+/g, (match) => {
					const numNewlines = match.length;
					let result = '\n\n';
					for (let i = 0; i < numNewlines - 2; i++) {
						result += '\u200B\n\n';
					}
					return result;
				});
				
				this.vditor.setValue(processedRemote);
			}
			this.lastLocal = remote;
		} else if (!this.initialHydrated) {
			this.vditor.setValue(this.options.defaultContent);
			this.lastLocal = '';
		}
		
		this.applyingRemote = false;
		this.initialHydrated = true;
		this._queuePaint();
	}

	/**
	 * Apply local changes to YJS text using diff-match-patch
	 * @private
	 */
	_applyLocalChangeToYText() {
		if (this.applyingRemote || this.composing) return;
		
		let next = this.vditor.getValue();
		next = next.replace(/\r\n/g, '\n');
		
		const prev = this.lastLocal;
		if (prev === next) return;

		const diffs = this.dmp.diff_main(prev, next);
		this.dmp.diff_cleanupEfficiency(diffs);

		let cursor = 0;
		this.doc.transact(() => {
			for (const [op, chunk] of diffs) {
				if (op === 0) { 
					cursor += chunk.length; 
				} else if (op === -1) { 
					this.ytext.delete(cursor, chunk.length); 
				} else if (op === 1) { 
					this.ytext.insert(cursor, chunk); 
					cursor += chunk.length; 
				}
			}
		});
		this.lastLocal = next;
	}

	/**
	 * Queue a repaint of remote cursors and selections
	 * @private
	 */
	_queuePaint() {
		if (!this.options.overlayElement) return;
		if (this.paintQueued) return;
		this.paintQueued = true;
		requestAnimationFrame(() => { 
			this.paintQueued = false; 
			this._paintOverlays(); 
		});
	}

	/**
	 * Paint remote cursors and selections
	 * @private
	 */
	_paintOverlays() {
		const overlay = this.options.overlayElement;
		if (!overlay) return;
		
		overlay.innerHTML = '';
		
		if (!this.vditor?.vditor?.ir) return;
		
		const root = this.vditor.vditor.ir.element;
		const editorWrapRect = this.options.editorWrapElement 
			? this.options.editorWrapElement.getBoundingClientRect()
			: root.getBoundingClientRect();
		
		const states = Array.from(this.awareness.getStates().entries());

		for (const [clientId, state] of states) {
			if (!state || !state.user || !state.cursor) continue;
			if (clientId === this.awareness.clientID) continue;

			const color = state.user.color || '#3b82f6';
			const name = state.user.name || 'user';
			const { anchor, head } = state.cursor;
			
			if (state.cursor.ts && (Date.now() - state.cursor.ts > 5000)) {
				continue;
			}
			
			const aNode = this._pathToNode(root, anchor?.path);
			const hNode = this._pathToNode(root, head?.path);

			if (!aNode || !hNode) continue;

			let aTarget = aNode, aOff = anchor.offset;
			let hTarget = hNode, hOff = head.offset;

			if (aNode.nodeType === Node.ELEMENT_NODE) {
				const textNode = this._firstTextNode(aNode);
				if (textNode) {
					aTarget = textNode;
					aOff = Math.min(aOff, textNode.textContent.length);
				} else {
					aTarget = aNode;
					aOff = 0;
				}
			}
			
			if (hNode.nodeType === Node.ELEMENT_NODE) {
				const textNode = this._firstTextNode(hNode);
				if (textNode) {
					hTarget = textNode;
					hOff = Math.min(hOff, textNode.textContent.length);
				} else {
					hTarget = hNode;
					hOff = 0;
				}
			}

			aOff = this._clampOffset(aTarget, aOff);
			hOff = this._clampOffset(hTarget, hOff);

			const rng = document.createRange();
			let cmp = 0;
			try {
				cmp = this._compareDomPosition(aTarget, aOff, hTarget, hOff);
				if (cmp <= 0) { 
					rng.setStart(aTarget, aOff); 
					rng.setEnd(hTarget, hOff); 
				} else { 
					rng.setStart(hTarget, hOff); 
					rng.setEnd(aTarget, aOff); 
				}
			} catch (err) {
				continue;
			}

			if (rng.collapsed) {
				let rect = this._firstNonZeroRect(rng) || rng.getBoundingClientRect();
				
				if (!rect || (rect.width === 0 && rect.height === 0)) {
					const container = rng.startContainer;
					if (container.nodeType === Node.ELEMENT_NODE) {
						rect = container.getBoundingClientRect();
					} else if (container.parentElement) {
						rect = container.parentElement.getBoundingClientRect();
					}
				}
				
				if (!rect || (rect.width === 0 && rect.height === 0)) continue;
				
				const { x, y } = this._toOverlayXY(rect, editorWrapRect, root);
				this._addCaret(overlay, x, y, color, name);
			} else {
				const rects = Array.from(rng.getClientRects());
				if (rects.length === 0) {
					const rect = rng.getBoundingClientRect();
					if (rect) this._addHighlightRect(overlay, rect, editorWrapRect, root, color);
				} else {
					rects.forEach(r => this._addHighlightRect(overlay, r, editorWrapRect, root, color));
				}
				
				const endRect = (cmp <= 0 ? this._lastNonZeroRect(rng) : this._firstNonZeroRect(rng)) 
					|| rng.getBoundingClientRect();
				if (endRect) {
					const { x, y } = this._toOverlayXY(endRect, editorWrapRect, root);
					this._addCaret(overlay, x, y, color, name);
				}
			}
		}
	}

	/**
	 * Add a caret element to the overlay
	 * @private
	 */
	_addCaret(overlay, x, y, color, name) {
		const caret = document.createElement('div');
		caret.className = 'remote-caret';
		caret.style.left = `${x}px`;
		caret.style.top = `${y}px`;
		caret.style.background = color;

		const label = document.createElement('div');
		label.className = 'remote-label';
		label.style.left = `${x + 3}px`;
		label.style.top = `${y}px`;
		label.style.background = color;
		label.textContent = name;

		overlay.appendChild(caret);
		overlay.appendChild(label);
	}

	/**
	 * Add a highlight rectangle to the overlay
	 * @private
	 */
	_addHighlightRect(overlay, r, rootRect, root, color) {
		if (!r || (r.width === 0 && r.height === 0)) return;
		const { x, y } = this._toOverlayXY(r, rootRect, root);
		const hl = document.createElement('div');
		hl.className = 'remote-sel';
		hl.style.left = `${x}px`;
		hl.style.top = `${y}px`;
		hl.style.width = `${r.width}px`;
		hl.style.height = `${r.height}px`;
		hl.style.background = color;
		overlay.appendChild(hl);
	}

	/**
	 * Convert rect coordinates to overlay coordinates
	 * @private
	 */
	_toOverlayXY(rect, editorWrapRect, rootEl) {
		return {
			x: rect.left - editorWrapRect.left + rootEl.scrollLeft,
			y: rect.top - editorWrapRect.top + rootEl.scrollTop
		};
	}

	/**
	 * Get first non-zero rect from range
	 * @private
	 */
	_firstNonZeroRect(range) {
		const rects = range.getClientRects();
		for (const r of rects) if (r.width || r.height) return r;
		return null;
	}

	/**
	 * Get last non-zero rect from range
	 * @private
	 */
	_lastNonZeroRect(range) {
		const rects = range.getClientRects();
		for (let i = rects.length - 1; i >= 0; i--) {
			const r = rects[i];
			if (r.width || r.height) return r;
		}
		return null;
	}

	// ========== Path/Offset Helper Methods ==========

	/**
	 * Convert DOM point to path/offset representation
	 * @private
	 */
	_pointToPathOffset(root, node, offset) {
		if (!node) return null;
		let n = node;
		let off = offset ?? 0;

		if (n.nodeType !== Node.TEXT_NODE) {
			try {
				const range = document.createRange();
				const maxOffset = n.nodeType === Node.ELEMENT_NODE
					? n.childNodes.length
					: (n.textContent?.length ?? 0);
				range.setStart(n, Math.max(0, Math.min(off, maxOffset)));
				range.collapse(true);
				n = range.startContainer;
				off = range.startOffset;
			} catch (err) {
				const leaf = this._firstTextNode(n);
				if (!leaf) {
					const path = this._nodeToPath(root, n);
					if (!path) return null;
					return { path, offset: 0 };
				}
				n = leaf;
				off = Math.min(leaf.textContent.length, off ?? 0);
			}
		}

		if (n.nodeType !== Node.TEXT_NODE) {
			const leaf = this._firstTextNode(n);
			if (!leaf) {
				const path = this._nodeToPath(root, n);
				if (!path) return null;
				return { path, offset: 0 };
			}
			n = leaf;
			off = Math.min(off ?? 0, leaf.textContent.length);
		}

		const path = this._nodeToPath(root, n);
		if (!path) return null;
		return { path, offset: off };
	}

	/**
	 * Convert DOM node to path array
	 * @private
	 */
	_nodeToPath(root, target) {
		const path = [];
		let n = target;
		while (n && n !== root) {
			const p = n.parentNode;
			if (!p) return null;
			const idx = Array.prototype.indexOf.call(p.childNodes, n);
			path.push(idx);
			n = p;
		}
		if (n !== root) return null;
		path.push(0);
		path.reverse();
		path[0] = -1;
		return path;
	}

	/**
	 * Convert path array to DOM node
	 * @private
	 */
	_pathToNode(root, path) {
		if (!Array.isArray(path) || path.length === 0) return null;
		let n = root;
		for (let i = 1; i < path.length; i++) {
			const idx = path[i];
			if (!n?.childNodes || idx < 0 || idx >= n.childNodes.length) return null;
			n = n.childNodes[idx];
		}
		return n;
	}

	/**
	 * Get first text node in element
	 * @private
	 */
	_firstTextNode(el) {
		if (!el) return null;
		const it = document.createNodeIterator(el, NodeFilter.SHOW_TEXT, null);
		return it.nextNode();
	}

	/**
	 * Clamp offset to valid range
	 * @private
	 */
	_clampOffset(node, off) {
		const max = node.nodeType === Node.TEXT_NODE
			? node.textContent.length
			: (node.childNodes?.length ?? 0);
		return Math.max(0, Math.min(off ?? 0, max));
	}

	/**
	 * Compare DOM positions
	 * @private
	 */
	_compareDomPosition(aNode, aOff, bNode, bOff) {
		if (aNode === bNode) return aOff - bOff;
		const pos = aNode.compareDocumentPosition(bNode);
		if (pos & Node.DOCUMENT_POSITION_FOLLOWING) return -1;
		if (pos & Node.DOCUMENT_POSITION_PRECEDING) return 1;
		return 0;
	}

	// ========== Utility Methods ==========

	/**
	 * Throttle function execution
	 * @private
	 */
	_throttle(fn, wait) {
		let last = 0, t = null, savedArgs = null, savedThis = null;
		return function throttled(...args) {
			const now = Date.now();
			const remaining = wait - (now - last);
			savedArgs = args;
			savedThis = this;
			if (remaining <= 0) {
				clearTimeout(t);
				t = null;
				last = now;
				fn.apply(savedThis, savedArgs);
				savedArgs = savedThis = null;
			} else if (!t) {
				t = setTimeout(() => {
					last = Date.now();
					t = null;
					fn.apply(savedThis, savedArgs);
					savedArgs = savedThis = null;
				}, remaining);
			}
		};
	}

	/**
	 * Generate random color
	 * @private
	 */
	_randomColor() {
		const h = Math.floor(Math.random() * 360);
		return `hsl(${h} 72% 52%)`;
	}

	// ========== Public API Methods ==========

	/**
	 * Update user information
	 * @param {Object} user - User object with name and color
	 */
	setUser(user) {
		this.options.user = { ...this.options.user, ...user };
		this.awareness.setLocalState({ user: this.options.user });
	}

	/**
	 * Get current YJS document content
	 * @returns {string} Current document text
	 */
	getText() {
		return this.ytext.toString();
	}

	/**
	 * Get connection status
	 * @returns {string} Current connection status
	 */
	getStatus() {
		return this.provider.wsconnected ? 'connected' : 'disconnected';
	}

	/**
	 * Get list of connected users
	 * @returns {Array} Array of user objects
	 */
	getUsers() {
		const users = [];
		this.awareness.getStates().forEach((state, clientId) => {
			if (state && state.user) {
				users.push({
					clientId,
					...state.user,
					isSelf: clientId === this.awareness.clientID
				});
			}
		});
		return users;
	}

	/**
	 * Destroy the binding and clean up resources
	 */
	destroy() {
		// Clear intervals
		if (this.repaintInterval) {
			clearInterval(this.repaintInterval);
			this.repaintInterval = null;
		}

		// Remove event listeners
		const root = this.vditor?.vditor?.ir?.element;
		if (root) {
			if (this.handlers.input) root.removeEventListener('input', this.handlers.input);
			if (this.handlers.compositionstart) root.removeEventListener('compositionstart', this.handlers.compositionstart);
			if (this.handlers.compositionend) root.removeEventListener('compositionend', this.handlers.compositionend);
			if (this.handlers.keydown) root.removeEventListener('keydown', this.handlers.keydown);
			if (this.handlers.scroll) root.removeEventListener('scroll', this.handlers.scroll, true);
		}

		if (this.handlers.selectionchange) {
			document.removeEventListener('selectionchange', this.handlers.selectionchange);
		}

		if (this.handlers.resize) {
			window.removeEventListener('resize', this.handlers.resize);
		}

		// Clear overlay
		if (this.options.overlayElement) {
			this.options.overlayElement.innerHTML = '';
		}

		// Disconnect provider
		if (this.provider) {
			this.provider.disconnect();
			this.provider.destroy();
		}

		// Clean up YJS doc
		if (this.doc) {
			this.doc.destroy();
		}

		// Clear references
		this.vditor = null;
		this.doc = null;
		this.ytext = null;
		this.provider = null;
		this.awareness = null;
	}
}

export default VditorYjsBinding;
