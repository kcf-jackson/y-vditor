# Vditor + Yjs Collaborative Editing Demo

### Test

```bash
npm test
```

Opens the test page showing mode guard validation and other tests.

For headless/remote environments (Codespaces, SSH servers):
```bash
npm run test:headless
```
Then access at `http://localhost:1235`

### Build for Productiont demonstrates collaborative editing using [Vditor](https://github.com/Vanessa219/vditor) editor with [Yjs](https://github.com/yjs/yjs) CRDT framework, featuring real-time cursor and selection tracking.

## Project Structure

```
.
├── index.html              # Main HTML file
├── index.js                # Application entry point (uses y-vditor binding)
├── package.json            # Dependencies and scripts
├── y-vditor/              # YJS binding module (follows y-prosemirror pattern)
│   ├── index.js           # Module exports
│   ├── y-vditor.js        # Main binding implementation
│   └── README.md          # Detailed binding documentation
├── VditorYjsBinding.js    # Legacy standalone class (deprecated)
└── index-modular.js       # Example using legacy class
```

## Features

✨ **Standard YJS Binding**: Follows the same pattern as `y-prosemirror`, `y-codemirror`  
🎯 **IR Mode Support**: Specifically designed for Vditor's IR (Instant Rendering) mode  
🔄 **Real-time Sync**: Collaborative editing with multiple users  
👥 **Cursor Tracking**: See where other users are typing and selecting  
🎨 **Color-coded Users**: Each user gets a unique color  
⚡ **Efficient Updates**: Uses diff-match-patch for minimal network traffic  
🛡️ **Mode Guard**: Enforces IR mode requirement with clear error messages

## Quick Start

### Install Dependencies

```bash
npm install
```

### Run Development Server

```bash
npm start
```

This will start Parcel dev server and open the app in your browser.

### Run Tests

```bash
npm test
```

Opens the test page showing mode guard validation and other tests.

### Build for Production

```bash
npm build
```

## Usage

### Using the y-vditor Binding (Recommended)

```javascript
import Vditor from 'vditor'
import * as Y from 'yjs'
import { WebsocketProvider } from 'y-websocket'
import { VditorBinding } from './y-vditor'

const ydoc = new Y.Doc()
const ytext = ydoc.getText('vditor')
const provider = new WebsocketProvider('wss://demos.yjs.dev', 'my-room', ydoc)

const vditor = new Vditor('editor', {
  mode: 'ir', // REQUIRED: IR mode only
  after() {
    const binding = new VditorBinding(
      ytext,
      vditor,
      provider.awareness,
      {
        overlayElement: document.getElementById('overlay'),
        editorWrapElement: document.getElementById('editor-wrap')
      }
    )
  }
})
```

### Important: IR Mode Requirement

The `y-vditor` binding **only works with IR mode**. It will throw a clear error if you try to use it with other modes:

```javascript
// ✅ Correct
const vditor = new Vditor('editor', { mode: 'ir' })

// ❌ Wrong - Will throw: "VditorBinding only supports IR mode"
const vditor = new Vditor('editor', { mode: 'wysiwyg' })
```

**Why IR mode only?**
- IR mode provides direct DOM access needed for cursor tracking
- Consistent content structure for path-based cursor resolution
- Other modes (WYSIWYG, SV) have different DOM structures

## Architecture

### y-vditor Module

Located in `./y-vditor/`, this module follows YJS binding conventions:

- **Constructor Pattern**: `new VditorBinding(ytext, vditor, awareness, options)`
- **Mutex Pattern**: Prevents infinite update loops
- **Transaction-based**: All Y.Text updates wrapped in transactions
- **Standard Lifecycle**: Implements `destroy()` for cleanup
- **Mode Validation**: Enforces IR mode requirement

### Comparison with Other YJS Bindings

| Feature | y-vditor | y-prosemirror | y-codemirror |
|---------|----------|---------------|--------------|
| Constructor Pattern | ✅ | ✅ | ✅ |
| Mutex for Updates | ✅ | ✅ | ✅ |
| Transaction-based | ✅ | ✅ | ✅ |
| destroy() Method | ✅ | ✅ | ✅ |
| Cursor Tracking | ✅ | ✅ | ✅ |
| Mode Validation | ✅ (IR only) | N/A | N/A |

## Key Implementation Details

### Blank Line Preservation

Vditor collapses multiple consecutive newlines. The binding automatically inserts zero-width spaces (`\u200B`) to preserve blank lines.

### Cursor Position Serialization

Cursor positions are serialized as DOM path arrays, making them stable across document changes:

```javascript
{
  anchor: { path: [-1, 2, 1, 0], offset: 5 },
  head: { path: [-1, 2, 1, 0], offset: 10 },
  ts: 1696234567890
}
```

### Update Flow

**Local Changes:**
```
User types → input event → diff calculation → Y.Text transaction → network sync
```

**Remote Changes:**
```
Network sync → Y.Text observer → mutex check → Vditor.setValue() → cursor restore
```

## Files Explained

### Core Files

- **`index.html`**: HTML structure with editor container and overlay for cursors
- **`index.js`**: Main application using the y-vditor binding
- **`y-vditor/y-vditor.js`**: YJS binding implementation following standard patterns

### Legacy Files (Deprecated)

- **`VditorYjsBinding.js`**: Old standalone class (kept for reference)
- **`index-modular.js`**: Example using the old class

### Documentation

- **`y-vditor/README.md`**: Detailed documentation for the binding
- **`README-VditorYjsBinding.md`**: Documentation for legacy class

## Documentation

- **[Testing Guide](./TESTING.md)** - How to run tests, what gets tested
- **[CDN Usage Guide](./CDN_USAGE.md)** - How to use y-vditor as a plain JS file via CDN
- **[Publishing Guide](./PUBLISHING.md)** - How to package and use y-vditor elsewhere
- **[Project Structure](./PROJECT_STRUCTURE.md)** - File organization and purposes
- **[y-vditor API](./y-vditor/README.md)** - Detailed binding documentation
- **[Architecture](./ARCHITECTURE.md)** - Visual diagrams and data flow
- **[Binding Patterns](./BINDING_PATTERNS.md)** - Comparison with other YJS bindings
- **[Quick Reference](./QUICK_REFERENCE.md)** - Quick lookup guide

## Testing Collaboration

1. Open the app in your browser
2. Copy the URL (including the hash if present)
3. Open the same URL in another tab or browser
4. Start typing in either instance
5. You'll see cursors and selections from other users

## Debugging

The following objects are exposed on `window` for debugging:

```javascript
window.ydoc        // Y.Doc instance
window.ytext       // Y.Text shared type
window.provider    // WebSocket provider
window.vditor      // Vditor editor instance
window.binding     // VditorBinding instance
```

Try in the console:
```javascript
// Check current content
console.log(window.ytext.toString())

// See connected users
console.log(window.provider.awareness.getStates())

// Force cursor repaint
window.binding._renderCursors()
```

## Browser Compatibility

- Chrome/Edge: ✅ Full support
- Firefox: ✅ Full support
- Safari: ✅ Full support
- Mobile browsers: ⚠️ Limited (cursor tracking may not work on touch devices)

## Known Limitations

1. **IR Mode Only**: Does not support WYSIWYG or SV modes
2. **Full Document Updates**: Uses `setValue()` for remote changes (not granular DOM updates)
3. **Cursor Stability**: Complex formatting changes may temporarily disrupt cursor positions
4. **Mobile Support**: Cursor tracking doesn't work well on mobile devices

## Contributing

When contributing to the y-vditor binding, please:

1. Maintain the constructor signature: `(ytext, editor, awareness, options)`
2. Keep the mutex pattern for preventing update loops
3. Use Y.Doc transactions for all Y.Text modifications
4. Implement proper cleanup in `destroy()`
5. Add tests for new features

## License

MIT

## Related Projects

- [yjs](https://github.com/yjs/yjs) - CRDT framework
- [y-websocket](https://github.com/yjs/y-websocket) - WebSocket provider
- [vditor](https://github.com/Vanessa219/vditor) - Markdown editor
- [y-prosemirror](https://github.com/yjs/y-prosemirror) - Similar binding for ProseMirror
