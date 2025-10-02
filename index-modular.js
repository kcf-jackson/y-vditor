import Vditor from 'vditor';
import { VditorYjsBinding } from './VditorYjsBinding.js';

// Initialize the application
initializeApp();

function initializeApp() {
	// Get room from URL hash or use default
	const room = location.hash.slice(1) || 'demo-vditor-yjs-ir-cursors-sel-umd-001';
	document.getElementById('room').textContent = room;

	// Get DOM elements for status and overlay
	const statusDot = document.getElementById('status-dot');
	const statusTxt = document.getElementById('status');
	const overlay = document.getElementById('overlay');
	const editorWrap = document.getElementById('editor-wrap');

	// Initialize Vditor editor
	const vditor = new Vditor('editor', {
		mode: 'ir',
		height: editorWrap.clientHeight,
		cache: { enable: false },
		toolbar: [
			'bold', 'italic', 'strike', 'link', '|', 
			'list', 'ordered-list', 'quote', 'code', '|', 
			'undo', 'redo', 'both'
		],
		after() {
			console.log('✓ Vditor initialized');

			// Create YJS binding with the initialized Vditor instance
			const binding = new VditorYjsBinding(vditor, {
				room: room,
				wsUrl: 'wss://demos.yjs.dev',
				user: {
					name: 'guest-' + Math.floor(Math.random() * 1000),
					color: randomColor()
				},
				defaultContent: '# Hello, IR cursors + selection 👋\n\nOpen this in two tabs. Type and select text.',
				overlayElement: overlay,
				editorWrapElement: editorWrap,
				onStatusChange: (status, color) => {
					statusTxt.textContent = status;
					statusDot.style.background = color;
				}
			});

			// Expose for debugging
			window.vditor = vditor;
			window.binding = binding;

			console.log('✓ YJS binding initialized');
			console.log('Available debug objects: window.vditor, window.binding');
			console.log('Methods: binding.getUsers(), binding.getText(), binding.getStatus()');
		}
	});
}

// Utility function to generate random colors
function randomColor() {
	const h = Math.floor(Math.random() * 360);
	return `hsl(${h} 72% 52%)`;
}
