# y-vditor Quick Reference

## Installation

```bash
npm install yjs y-websocket vditor diff-match-patch
```

## Basic Usage

```javascript
import Vditor from 'vditor'
import * as Y from 'yjs'
import { WebsocketProvider } from 'y-websocket'
import { VditorBinding } from './y-vditor'

const ydoc = new Y.Doc()
const ytext = ydoc.getText('vditor')
const provider = new WebsocketProvider('wss://demos.yjs.dev', 'room', ydoc)

const vditor = new Vditor('editor', {
  mode: 'ir', // ⚠️ REQUIRED
  after() {
    const binding = new VditorBinding(ytext, vditor, provider.awareness)
  }
})
```

## Constructor

```javascript
new VditorBinding(ytext, vditor, awareness, options)
```

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `ytext` | Y.Text | ✅ Yes | Shared Y.Text instance |
| `vditor` | Vditor | ✅ Yes | Vditor editor instance (IR mode) |
| `awareness` | Awareness | ❌ No | For cursor/selection tracking |
| `options` | Object | ❌ No | Configuration options |

### Options

```javascript
{
  overlayElement: HTMLElement,      // For rendering cursors
  editorWrapElement: HTMLElement    // For coordinate calculations
}
```

## Methods

### `destroy()`
Clean up all resources.

```javascript
binding.destroy()
```

## Mode Requirement

⚠️ **Only IR mode is supported**

```javascript
// ✅ Correct
new Vditor('editor', { mode: 'ir' })

// ❌ Wrong - Will throw error
new Vditor('editor', { mode: 'wysiwyg' })
new Vditor('editor', { mode: 'sv' })
```

## Error Messages

| Error | Cause | Solution |
|-------|-------|----------|
| `VditorBinding requires a Y.Text instance` | Invalid ytext parameter | Pass Y.Text: `ydoc.getText('name')` |
| `VditorBinding requires a valid Vditor instance` | Invalid vditor parameter | Pass initialized Vditor instance |
| `VditorBinding only supports IR mode` | Wrong Vditor mode | Set `mode: 'ir'` in Vditor options |
| `VditorBinding requires Vditor IR element` | IR not initialized | Create binding in `after()` callback |

## Complete Example

```html
<!DOCTYPE html>
<html>
<head>
  <link rel="stylesheet" href="https://unpkg.com/vditor/dist/index.css">
  <style>
    #editor-wrap { position: relative; height: 600px; }
    #overlay { position: absolute; pointer-events: none; inset: 0; }
    .remote-caret {
      position: absolute;
      width: 2px;
      height: 1.2em;
      transform: translateY(-0.2em);
      border-radius: 2px;
      opacity: 0.9;
    }
    .remote-label {
      position: absolute;
      transform: translateY(-1.6em);
      padding: 2px 6px;
      border-radius: 999px;
      font-size: 12px;
      color: #fff;
      white-space: nowrap;
      opacity: 0.95;
    }
    .remote-sel {
      position: absolute;
      border-radius: 2px;
      opacity: 0.25;
    }
  </style>
</head>
<body>
  <div id="editor-wrap">
    <div id="editor"></div>
    <div id="overlay"></div>
  </div>

  <script type="module">
    import Vditor from 'vditor'
    import * as Y from 'yjs'
    import { WebsocketProvider } from 'y-websocket'
    import { VditorBinding } from './y-vditor'

    // Setup Yjs
    const ydoc = new Y.Doc()
    const ytext = ydoc.getText('vditor')
    const provider = new WebsocketProvider(
      'wss://demos.yjs.dev',
      'my-room',
      ydoc
    )
    
    // Set user info
    provider.awareness.setLocalState({
      user: {
        name: 'User-' + Math.floor(Math.random() * 1000),
        color: `hsl(${Math.floor(Math.random() * 360)} 72% 52%)`
      }
    })

    // Initialize Vditor
    const vditor = new Vditor('editor', {
      mode: 'ir',
      height: 600,
      after() {
        // Create binding
        const binding = new VditorBinding(
          ytext,
          vditor,
          provider.awareness,
          {
            overlayElement: document.getElementById('overlay'),
            editorWrapElement: document.getElementById('editor-wrap')
          }
        )

        // Cleanup
        window.addEventListener('beforeunload', () => {
          binding.destroy()
          provider.destroy()
        })
      }
    })
  </script>
</body>
</html>
```

## Common Patterns

### Set default content

```javascript
provider.on('sync', (isSynced) => {
  if (isSynced && ytext.length === 0) {
    ydoc.transact(() => {
      ytext.insert(0, '# Welcome\n\nStart typing...')
    })
  }
})
```

### Custom user colors

```javascript
provider.awareness.setLocalState({
  user: {
    name: 'Alice',
    color: '#3b82f6'  // Blue
  }
})
```

### Get connected users

```javascript
const users = []
provider.awareness.getStates().forEach((state, clientId) => {
  if (state && state.user) {
    users.push(state.user)
  }
})
console.log('Connected users:', users)
```

### Listen to status changes

```javascript
provider.on('status', (event) => {
  console.log('Connection status:', event.status)
  // 'connected', 'connecting', or 'disconnected'
})
```

## Debugging

Objects exposed on `window`:

```javascript
window.ydoc        // Y.Doc instance
window.ytext       // Y.Text shared type
window.provider    // WebSocket provider
window.vditor      // Vditor instance
window.binding     // VditorBinding instance
```

Debug commands:

```javascript
// Get current content
console.log(window.ytext.toString())

// Get awareness states
console.log(window.provider.awareness.getStates())

// Check binding state
console.log(window.binding._lastValue)

// Force cursor repaint
window.binding._renderCursors()
```

## Comparison with Other Bindings

| Feature | y-vditor | y-prosemirror | y-codemirror |
|---------|----------|---------------|--------------|
| Y.Text as source | ✅ | ✅ | ✅ |
| Transaction-based | ✅ | ✅ | ✅ |
| Mutex pattern | ✅ | ✅ | ✅ |
| Awareness support | ✅ | ✅ | ✅ |
| destroy() method | ✅ | ✅ | ✅ |
| Mode validation | ✅ (IR only) | - | - |

## Limitations

- ⚠️ IR mode only (no WYSIWYG, no SV)
- ⚠️ Uses full document updates (not granular)
- ⚠️ Mobile cursor tracking limited
- ⚠️ Complex formatting may disrupt cursors temporarily

## Links

- [y-vditor Documentation](./y-vditor/README.md)
- [Architecture Diagram](./ARCHITECTURE.md)
- [Binding Patterns](./BINDING_PATTERNS.md)
- [Yjs Documentation](https://docs.yjs.dev)
- [Vditor Documentation](https://b3log.org/vditor/)

## License

MIT
