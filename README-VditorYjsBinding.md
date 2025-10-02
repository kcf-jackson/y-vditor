# VditorYjsBinding

A modular class that provides collaborative editing capabilities for Vditor using Yjs (CRDT) with real-time cursor and selection tracking.

## Features

- 🔄 **Real-time Collaboration**: Multiple users can edit the same document simultaneously
- 👆 **Cursor Tracking**: See where other users are typing in real-time
- 🎨 **Selection Highlighting**: View other users' text selections
- 🔌 **WebSocket Provider**: Uses Yjs WebSocket provider for synchronization
- 🎯 **Efficient Synchronization**: Uses diff-match-patch for minimal updates
- 🧹 **Clean API**: Easy to initialize and destroy

## Installation

```bash
npm install yjs y-websocket vditor diff-match-patch
```

## Basic Usage

```javascript
import Vditor from 'vditor';
import { VditorYjsBinding } from './VditorYjsBinding.js';

// Initialize Vditor
const vditor = new Vditor('editor', {
  mode: 'ir',
  after() {
    // Create YJS binding after Vditor is ready
    const binding = new VditorYjsBinding(vditor, {
      room: 'my-collaborative-room',
      wsUrl: 'wss://demos.yjs.dev',
      user: {
        name: 'Alice',
        color: '#3b82f6'
      }
    });
  }
});
```

## Configuration Options

```javascript
const binding = new VditorYjsBinding(vditorInstance, {
  // Required: Name of the collaborative room
  room: 'my-room',
  
  // WebSocket server URL (default: 'wss://demos.yjs.dev')
  wsUrl: 'wss://demos.yjs.dev',
  
  // User information
  user: {
    name: 'Alice',              // User display name
    color: '#3b82f6'            // User color for cursor/selection
  },
  
  // Default content when document is empty
  defaultContent: '# Hello World',
  
  // Callback for connection status changes
  onStatusChange: (status, color) => {
    console.log(`Status: ${status}`);
    // status can be: 'connected', 'connecting…', 'disconnected'
  },
  
  // DOM element for rendering remote cursors/selections
  overlayElement: document.getElementById('overlay'),
  
  // Wrapper element for coordinate calculations
  editorWrapElement: document.getElementById('editor-wrap')
});
```

## API Methods

### `setUser(user)`
Update the current user's information.

```javascript
binding.setUser({ name: 'Bob', color: '#ef4444' });
```

### `getText()`
Get the current document content as a string.

```javascript
const content = binding.getText();
console.log(content);
```

### `getStatus()`
Get the current connection status.

```javascript
const status = binding.getStatus(); // 'connected' or 'disconnected'
```

### `getUsers()`
Get a list of all connected users.

```javascript
const users = binding.getUsers();
// Returns: [
//   { clientId: 123, name: 'Alice', color: '#3b82f6', isSelf: true },
//   { clientId: 456, name: 'Bob', color: '#ef4444', isSelf: false }
// ]
```

### `destroy()`
Clean up all resources and disconnect. Call this when you're done with the binding.

```javascript
binding.destroy();
```

## Complete Example with UI

```html
<!DOCTYPE html>
<html>
<head>
  <link rel="stylesheet" href="https://unpkg.com/vditor/dist/index.css">
  <style>
    #editor-wrap { position: relative; height: 600px; }
    #overlay { position: absolute; pointer-events: none; top: 0; left: 0; }
    .remote-caret { position: absolute; width: 2px; height: 1.2em; }
    .remote-label {
      position: absolute;
      padding: 2px 6px;
      border-radius: 3px;
      color: white;
      font-size: 11px;
      white-space: nowrap;
    }
    .remote-sel { position: absolute; opacity: 0.2; }
  </style>
</head>
<body>
  <div id="status">
    <span id="status-dot"></span>
    <span id="status-text">connecting…</span>
    <span>Room: <span id="room"></span></span>
  </div>
  
  <div id="editor-wrap">
    <div id="editor"></div>
    <div id="overlay"></div>
  </div>

  <script type="module">
    import Vditor from 'vditor';
    import { VditorYjsBinding } from './VditorYjsBinding.js';

    const room = location.hash.slice(1) || 'demo-room';
    document.getElementById('room').textContent = room;

    const vditor = new Vditor('editor', {
      mode: 'ir',
      height: 600,
      after() {
        const binding = new VditorYjsBinding(vditor, {
          room: room,
          user: {
            name: 'User-' + Math.floor(Math.random() * 1000),
            color: `hsl(${Math.floor(Math.random() * 360)} 72% 52%)`
          },
          overlayElement: document.getElementById('overlay'),
          editorWrapElement: document.getElementById('editor-wrap'),
          onStatusChange: (status, color) => {
            document.getElementById('status-text').textContent = status;
            document.getElementById('status-dot').style.background = color;
          }
        });

        // Clean up on page unload
        window.addEventListener('beforeunload', () => {
          binding.destroy();
        });
      }
    });
  </script>
</body>
</html>
```

## Architecture

The `VditorYjsBinding` class encapsulates:

1. **YJS Document**: Manages the collaborative document state
2. **WebSocket Provider**: Handles network synchronization
3. **Awareness**: Tracks user presence and cursor positions
4. **Event Handlers**: Manages editor input, selection, and composition events
5. **Diff Synchronization**: Uses diff-match-patch for efficient text updates
6. **Overlay Rendering**: Paints remote cursors and selections

## Key Features Explained

### Blank Line Preservation
The binding automatically preserves blank lines by inserting zero-width spaces, preventing Vditor from collapsing multiple consecutive newlines.

### Cursor Position Tracking
Cursor positions are tracked using DOM path arrays, allowing accurate restoration even as the document changes.

### Efficient Updates
Local changes are detected using diff-match-patch and only the differences are transmitted over the network.

### Selection Highlighting
Remote user selections are rendered as colored overlays that scroll with the document.

## Debugging

The binding can be accessed via the global scope for debugging:

```javascript
// Access the binding instance
console.log(window.binding);

// Check connected users
console.log(window.binding.getUsers());

// Get current document text
console.log(window.binding.getText());

// Check connection status
console.log(window.binding.getStatus());
```

## License

MIT
