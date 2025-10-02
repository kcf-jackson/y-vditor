
import * as Y from 'yjs';
import { WebsocketProvider } from 'y-websocket';
import Vditor from 'vditor';
import DiffMatchPatch from 'diff-match-patch';

// Expose for debug (optional)
window.Y = Y;
window.yws = { WebsocketProvider };
window.Vditor = Vditor;
window.diff_match_patch = DiffMatchPatch;

initializeApp();

// Our app: runs AFTER the dependencies are loaded
function initializeApp() {
	// --- Verify all dependencies are available
	if (!window.Y) {
		console.error('Yjs not available');
		alert('Yjs failed to load. See console.');
		return;
	}
	if (!window.yws) {
		console.error('y-websocket not available');
		alert('y-websocket failed to load. See console.');
		return;
	}
	if (!window.Vditor) {
		console.error('Vditor not available');
		alert('Vditor failed to load. See console.');
		return;
	}
	if (!window.diff_match_patch) {
		console.error('diff-match-patch not available');
		alert('diff-match-patch failed to load. See console.');
		return;
	}

	console.log('✓ All dependencies verified, starting application...');

	// ---------- Yjs ----------
	const doc = new window.Y.Doc();
	const room = location.hash.slice(1) || 'demo-vditor-yjs-ir-cursors-sel-umd-001';
	document.getElementById('room').textContent = room;
	const provider = new window.yws.WebsocketProvider('wss://demos.yjs.dev', room, doc);
	const awareness = provider.awareness;
	const ytext = doc.getText('markdown');
	const defaultMarkdown = '# Hello, IR cursors + selection 👋\n\nOpen this in two tabs. Type and select text.';
	let isSynced = false;
	let initialHydrated = false;
	let docInitialized = false;

	const me = { name: 'guest-' + Math.floor(Math.random() * 1000), color: randomColor() };
	awareness.setLocalState({ user: me });

	// Status UI
	const statusDot = document.getElementById('status-dot');
	const statusTxt = document.getElementById('status');
	provider.on('status', e => {
		if (e.status === 'connected') setStatus('connected', '#3fb950');
		else if (e.status === 'connecting') setStatus('connecting…', '#d29922');
		else setStatus('disconnected', '#f85149');
	});
	function setStatus(s, c) { statusTxt.textContent = s; statusDot.style.background = c; }
	provider.on('sync', synced => {
		isSynced = synced;
		if (synced) {
			hydrateFromYText();
		}
	});

	// ---------- Vditor (IR only) ----------
	let v = null;
	let applyingRemote = false;
	let composing = false;
	let lastLocal = '';

	const overlay = document.getElementById('overlay');

	initEditor();

	function initEditor() {
		v = new Vditor('editor', {
			mode: 'ir',
			height: document.getElementById('editor-wrap').clientHeight,
			cache: { enable: false },
			toolbar: ['bold', 'italic', 'strike', 'link', '|', 'list', 'ordered-list', 'quote', 'code', '|', 'undo', 'redo', 'both'],
			after() {
				// Don't set initial content here - wait for sync in hydrateFromYText
				const root = v.vditor.ir.element;


				// Minimal-diff via diff-match-patch (browser global)
				let dmp = new window.diff_match_patch();
				dmp.Diff_Timeout = 0.5;
				dmp.Diff_EditCost = 4;

				let pushTimer = null;
				const schedulePush = () => {
					if (applyingRemote || composing) return;
					if (pushTimer) cancelAnimationFrame(pushTimer);
					pushTimer = requestAnimationFrame(() => applyLocalChangeToYText(dmp));
				};

				root.addEventListener('input', schedulePush);
				root.addEventListener('compositionstart', () => composing = true);
				root.addEventListener('compositionend', () => { composing = false; schedulePush(); });

				// Track Enter key presses to preserve blank lines
				// When user presses Enter, check if we need to add zero-width space
				let lastEnterTime = 0;
				root.addEventListener('keydown', (e) => {
					if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
						lastEnterTime = Date.now();
						
						// After Enter is processed, check if we created an empty paragraph
						setTimeout(() => {
							const sel = window.getSelection();
							if (sel && sel.rangeCount > 0) {
								const range = sel.getRangeAt(0);
								const container = range.startContainer;
								
								// Get the parent paragraph element
								let para = container.nodeType === Node.ELEMENT_NODE 
									? container 
									: container.parentElement;
								
								// Walk up to find the paragraph/block element
								while (para && para !== root && !para.hasAttribute('data-block')) {
									para = para.parentElement;
								}
								
								if (para && para !== root) {
									const text = para.textContent || '';
									// If paragraph is empty or only has whitespace, add zero-width space
									if (text.trim() === '' && !text.includes('\u200B')) {
										const zwsp = document.createTextNode('\u200B');
										// Insert at the beginning of the paragraph
										if (para.firstChild) {
											para.insertBefore(zwsp, para.firstChild);
										} else {
											para.appendChild(zwsp);
										}
										// Move cursor after the zero-width space
										const newRange = document.createRange();
										newRange.setStartAfter(zwsp);
										newRange.collapse(true);
										sel.removeAllRanges();
										sel.addRange(newRange);
										schedulePush();
									}
								}
							}
						}, 20);
					}
				});

				// Selection & caret broadcasting (collapsed + ranges)
				document.addEventListener('selectionchange', throttle(() => {
					if (!root.contains(document.activeElement)) {
						// Editor lost focus - clear cursor position
						awareness.setLocalStateField('cursor', null);
						return;
					}
					const sel = window.getSelection();
					if (!sel || sel.rangeCount === 0) {
						// No selection - clear cursor
						awareness.setLocalStateField('cursor', null);
						return;
					}

					const anchorInfo = pointToPathOffset(root, sel.anchorNode, sel.anchorOffset);
					const focusInfo = pointToPathOffset(root, sel.focusNode, sel.focusOffset);
					
					if (!anchorInfo || !focusInfo) {
						console.warn('Could not resolve cursor position:', {
							anchorNode: sel.anchorNode,
							anchorOffset: sel.anchorOffset,
							focusNode: sel.focusNode,
							focusOffset: sel.focusOffset
						});
						// Don't broadcast invalid cursor position
						return;
					}
					
					// Check if cursor is at document start (potential idle/default state)
					// If both anchor and focus are at the very beginning and editor doesn't have focus
					const isAtStart = anchorInfo.path?.length === 2 && 
					                  anchorInfo.offset === 0 && 
					                  focusInfo.path?.length === 2 && 
					                  focusInfo.offset === 0;
					
					if (isAtStart && !document.hasFocus()) {
						// Likely an idle state, don't broadcast
						awareness.setLocalStateField('cursor', null);
						return;
					}
					
					const mdSelection = typeof v.getSelection === 'function' ? v.getSelection() : null;

					awareness.setLocalStateField('cursor', {
						anchor: anchorInfo,
						head: focusInfo,
						markdown: mdSelection ? { start: mdSelection.start, end: mdSelection.end } : null,
						ts: Date.now()
					});
				}, 40));

				// Remote text updates
				ytext.observe(() => {
					hydrateFromYText();
				});

				// Awareness → repaint
				awareness.on('change', queuePaint);
				window.addEventListener('resize', queuePaint);
				root.addEventListener('scroll', queuePaint, true);
				setInterval(queuePaint, 800); // periodic safety repaint
				hydrateFromYText();
			}
		});
	}

	// ---------- Local → Y.Text minimal diffs ----------
	function hydrateFromYText() {
		if (!v) return;
		
		applyingRemote = true;
		let remote = ytext.toString();
		
		// Normalize line endings for consistency
		remote = remote.replace(/\r\n/g, '\n');
		
		// Only initialize document if we're synced and there's no content yet
		if (isSynced && !remote && !docInitialized) {
			docInitialized = true;
			doc.transact(() => {
				ytext.insert(0, defaultMarkdown);
			});
			v.setValue(defaultMarkdown);
			lastLocal = defaultMarkdown;
			applyingRemote = false;
			initialHydrated = true;
			queuePaint();
			return;
		}

		// Apply remote content if it exists and differs from current
		if (remote) {
			docInitialized = true;
			let current = v.getValue();
			current = current.replace(/\r\n/g, '\n');
			
			if (remote !== current) {
				// Vditor collapses 3+ consecutive newlines into 2 newlines
				// To preserve blank lines, insert zero-width space between paragraphs
				let processedRemote = remote;
				
				// Replace sequences of 3+ newlines with newlines separated by zero-width spaces
				// Example: "\n\n\n" becomes "\n\n\u200B\n\n"
				processedRemote = processedRemote.replace(/\n\n\n+/g, (match) => {
					const numNewlines = match.length;
					// We need (numNewlines - 2) empty paragraphs with zero-width spaces
					let result = '\n\n'; // First paragraph break
					for (let i = 0; i < numNewlines - 2; i++) {
						result += '\u200B\n\n'; // Empty paragraph with zero-width space
					}
					return result;
				});
				
				v.setValue(processedRemote);
				
				// Check what we got back
				const afterValue = v.getValue().replace(/\r\n/g, '\n');
			}
			// Always update lastLocal to match remote, even if setValue wasn't called
			// This prevents drift between lastLocal and the actual ytext content
			lastLocal = remote;
		} else if (!initialHydrated) {
			// First time setup with default content (only for display, not synced yet)
			// But keep lastLocal empty to match ytext
			v.setValue(defaultMarkdown);
			lastLocal = ''; // Keep this in sync with ytext (which is empty)
		}
		
		applyingRemote = false;
		initialHydrated = true;
		queuePaint();
	}

	function applyLocalChangeToYText(dmp) {
		if (applyingRemote || composing) return;
		
		// Get the value - in IR mode, getValue() should return markdown
		let next = v.getValue();
		
		// Vditor might normalize line endings, ensure consistent line endings
		next = next.replace(/\r\n/g, '\n');
		
		const prev = lastLocal;
		
		if (prev === next) return;

		const diffs = dmp.diff_main(prev, next);
		dmp.diff_cleanupEfficiency(diffs);

		let cursor = 0;
		doc.transact(() => {
			for (const [op, chunk] of diffs) {
				if (op === 0) { cursor += chunk.length; }
				else if (op === -1) { ytext.delete(cursor, chunk.length); }
				else if (op === 1) { ytext.insert(cursor, chunk); cursor += chunk.length; }
			}
		});
		lastLocal = next;
	}

	// ---------- Remote cursor & selection painting ----------
	let paintQueued = false;
	function queuePaint() {
		if (paintQueued) return;
		paintQueued = true;
		requestAnimationFrame(() => { paintQueued = false; paintOverlays(); });
	}

	function paintOverlays() {
		overlay.innerHTML = '';
		if (!v?.vditor?.ir) return;
		const root = v.vditor.ir.element;
		const rootRect = root.getBoundingClientRect();
		const editorWrapRect = document.getElementById('editor-wrap').getBoundingClientRect();
		const states = Array.from(awareness.getStates().entries());

		for (const [clientId, state] of states) {
			if (!state || !state.user || !state.cursor) continue;
			if (clientId === awareness.clientID) continue;

			const color = state.user.color || '#3b82f6';
			const name = state.user.name || 'user';

			const { anchor, head } = state.cursor;
			
			// Skip if cursor data is stale (older than 5 seconds)
			// This prevents showing stale cursors when user goes idle/unfocused
			if (state.cursor.ts && (Date.now() - state.cursor.ts > 5000)) {
				continue;
			}
			
			const aNode = pathToNode(root, anchor?.path);
			const hNode = pathToNode(root, head?.path);

			// If we can't resolve the path, skip this cursor instead of showing at position 0
			if (!aNode || !hNode) {
				console.warn('Could not resolve remote cursor path', { anchor, head });
				continue;
			}

			// Normalize nodes to text nodes if possible, or keep element nodes with proper offsets
			let aTarget = aNode, aOff = anchor.offset;
			let hTarget = hNode, hOff = head.offset;

			// If we have an element node, try to find the appropriate text node
			if (aNode.nodeType === Node.ELEMENT_NODE) {
				const textNode = firstTextNode(aNode);
				if (textNode) {
					aTarget = textNode;
					// Clamp offset to the text node's length
					aOff = Math.min(aOff, textNode.textContent.length);
				} else {
					// Empty element - use the element itself with offset 0
					aTarget = aNode;
					aOff = 0;
				}
			}
			
			if (hNode.nodeType === Node.ELEMENT_NODE) {
				const textNode = firstTextNode(hNode);
				if (textNode) {
					hTarget = textNode;
					// Clamp offset to the text node's length
					hOff = Math.min(hOff, textNode.textContent.length);
				} else {
					// Empty element - use the element itself with offset 0
					hTarget = hNode;
					hOff = 0;
				}
			}

			aOff = clampOffset(aTarget, aOff);
			hOff = clampOffset(hTarget, hOff);

			const rng = document.createRange();
			let cmp = 0; // Initialize cmp outside try block
			try {
				cmp = compareDomPosition(aTarget, aOff, hTarget, hOff);
				if (cmp <= 0) { rng.setStart(aTarget, aOff); rng.setEnd(hTarget, hOff); }
				else { rng.setStart(hTarget, hOff); rng.setEnd(aTarget, aOff); }
			} catch (err) {
				console.warn('Failed to set range for remote cursor:', err, { aTarget, aOff, hTarget, hOff });
				continue;
			}

			if (rng.collapsed) {
				let rect = firstNonZeroRect(rng) || rng.getBoundingClientRect();
				
				// If we still don't have a valid rect, try getting it from the container element
				if (!rect || (rect.width === 0 && rect.height === 0)) {
					const container = rng.startContainer;
					if (container.nodeType === Node.ELEMENT_NODE) {
						rect = container.getBoundingClientRect();
					} else if (container.parentElement) {
						rect = container.parentElement.getBoundingClientRect();
					}
				}
				
				if (!rect || (rect.width === 0 && rect.height === 0)) {
					console.warn('Could not get rect for remote cursor');
					continue;
				}
				
				const { x, y } = toOverlayXY(rect, editorWrapRect, root);
				addCaret(x, y, color, name);
			} else {
				// Selection highlights
				const rects = Array.from(rng.getClientRects());
				if (rects.length === 0) {
					const rect = rng.getBoundingClientRect();
					if (rect) addHighlightRect(rect, editorWrapRect, root, color);
				} else {
					rects.forEach(r => addHighlightRect(r, editorWrapRect, root, color));
				}
				// Also caret at head end
				const endRect = (cmp <= 0 ? lastNonZeroRect(rng) : firstNonZeroRect(rng)) || rng.getBoundingClientRect();
				if (endRect) {
					const { x, y } = toOverlayXY(endRect, editorWrapRect, root);
					addCaret(x, y, color, name);
				}
			}
		}
	}

	function addCaret(x, y, color, name) {
		const caret = document.createElement('div');
		caret.className = 'remote-caret';
		caret.style.left = `${x}px`; caret.style.top = `${y}px`;
		caret.style.background = color;

		const label = document.createElement('div');
		label.className = 'remote-label';
		label.style.left = `${x + 3}px`; label.style.top = `${y}px`;
		label.style.background = color;
		label.textContent = name;

		overlay.appendChild(caret);
		overlay.appendChild(label);
	}

	function addHighlightRect(r, rootRect, root, color) {
		if (!r || (r.width === 0 && r.height === 0)) return;
		const { x, y } = toOverlayXY(r, rootRect, root);
		const hl = document.createElement('div');
		hl.className = 'remote-sel';
		hl.style.left = `${x}px`;
		hl.style.top = `${y}px`;
		hl.style.width = `${r.width}px`;
		hl.style.height = `${r.height}px`;
		hl.style.background = color; // opacity via CSS
		overlay.appendChild(hl);
	}

	function toOverlayXY(rect, editorWrapRect, rootEl) {
		return {
			x: rect.left - editorWrapRect.left + rootEl.scrollLeft,
			y: rect.top - editorWrapRect.top + rootEl.scrollTop
		};
	}

	function firstNonZeroRect(range) {
		const rects = range.getClientRects();
		for (const r of rects) if (r.width || r.height) return r;
		return null;
	}
	function lastNonZeroRect(range) {
		const rects = range.getClientRects();
		for (let i = rects.length - 1; i >= 0; i--) {
			const r = rects[i];
			if (r.width || r.height) return r;
		}
		return null;
	}

	// ---------- Path/offset helpers ----------
	function pointToPathOffset(root, node, offset) {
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
				// If we can't create a range, try to find the nearest text node
				const leaf = firstTextNode(n);
				if (!leaf) {
					// No text node found - element might be empty
					// Use the element itself and offset 0
					const path = nodeToPath(root, n);
					if (!path) return null;
					return { path, offset: 0 };
				}
				n = leaf;
				off = Math.min(leaf.textContent.length, off ?? 0);
			}
		}

		if (n.nodeType !== Node.TEXT_NODE) {
			const leaf = firstTextNode(n);
			if (!leaf) {
				// No text node found - use the element itself
				const path = nodeToPath(root, n);
				if (!path) return null;
				return { path, offset: 0 };
			}
			n = leaf;
			off = Math.min(off ?? 0, leaf.textContent.length);
		}

		const path = nodeToPath(root, n);
		if (!path) return null;
		return { path, offset: off };
	}

	function nodeToPath(root, target) {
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
		path[0] = -1; // sentinel for root
		return path;
	}

	function pathToNode(root, path) {
		if (!Array.isArray(path) || path.length === 0) return null;
		let n = root;
		for (let i = 1; i < path.length; i++) {
			const idx = path[i];
			if (!n?.childNodes || idx < 0 || idx >= n.childNodes.length) return null;
			n = n.childNodes[idx];
		}
		// Return the node at the path - don't convert element nodes to text nodes here
		// The offset will be handled properly in the calling code
		return n;
	}

	function firstTextNode(el) {
		if (!el) return null;
		const it = document.createNodeIterator(el, NodeFilter.SHOW_TEXT, null);
		return it.nextNode();
	}

	function clampOffset(node, off) {
		const max = node.nodeType === Node.TEXT_NODE
			? node.textContent.length
			: (node.childNodes?.length ?? 0);
		return Math.max(0, Math.min(off ?? 0, max));
	}

	function compareDomPosition(aNode, aOff, bNode, bOff) {
		if (aNode === bNode) return aOff - bOff;
		const pos = aNode.compareDocumentPosition(bNode);
		if (pos & Node.DOCUMENT_POSITION_FOLLOWING) return -1;
		if (pos & Node.DOCUMENT_POSITION_PRECEDING) return 1;
		return 0;
	}

	// ---------- utils ----------
	function throttle(fn, wait) {
		let last = 0, t = null, savedArgs = null, savedThis = null;
		return function throttled(...args) {
			const now = Date.now();
			const remaining = wait - (now - last);
			savedArgs = args; savedThis = this;
			if (remaining <= 0) {
				clearTimeout(t); t = null; last = now;
				fn.apply(savedThis, savedArgs);
				savedArgs = savedThis = null;
			} else if (!t) {
				t = setTimeout(() => {
					last = Date.now(); t = null;
					fn.apply(savedThis, savedArgs);
					savedArgs = savedThis = null;
				}, remaining);
			}
		};
	}

	function randomColor() {
		const h = Math.floor(Math.random() * 360);
		return `hsl(${h} 72% 52%)`;
	}

	// Expose for quick debug
	window.ytext = ytext; window.awareness = awareness; window.doc = doc; window.provider = provider;
} // end initializeApp
