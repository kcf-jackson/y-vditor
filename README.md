# y-vditor

A [Yjs](https://github.com/yjs/yjs) binding for [Vditor](https://github.com/Vanessa219/vditor) editor. 
Currently, it only supports the instant rendering (IR) mode. Real-time cursor and selection tracking have been implemented. The binding is structured to follow the [other bindings](https://docs.yjs.dev/ecosystem/editor-bindings).

- See `dist/y-vditor.js` and `dist/y-vditor.min.js` for the built library.
- For demo, serve and access `demo/index.html`
- Run `npm install` to install the dependencies and `npm run build:browser` to build the library from source.
- For testing, serve and access `tests/test.html`.


## Usage

### Using the y-vditor Binding 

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

The `y-vditor` binding **only works with IR mode**. It will throw an error if you try to use it with other modes.

**Why IR mode only?**
- IR mode provides direct DOM access needed for cursor tracking
- Consistent content structure for path-based cursor resolution
- Other modes (WYSIWYG, SV) have different DOM structures



## Key Implementation Details

### Blank Line Preservation

The binding automatically inserts zero-width spaces (`\u200B`) to preserve blank lines.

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


## License

MIT

## Related Projects

- [yjs](https://github.com/yjs/yjs) - CRDT framework
- [y-websocket](https://github.com/yjs/y-websocket) - WebSocket provider
- [vditor](https://github.com/Vanessa219/vditor) - Markdown editor
- [y-prosemirror](https://github.com/yjs/y-prosemirror) - Similar binding for ProseMirror
