# y-vditor Demo

This demo shows collaborative editing with Vditor and Yjs, including real-time cursors and selections.

## Running the Demo

Open `index.html` in your browser via a local server:

### Option 1: Using Python
```bash
cd demo
python3 -m http.server 8000
```
Then open: http://localhost:8000

### Option 2: Using Node.js http-server
```bash
cd demo
npx http-server -p 8000
```
Then open: http://localhost:8000

### Option 3: Using VS Code Live Server
1. Install "Live Server" extension in VS Code
2. Right-click `index.html` → "Open with Live Server"

### Option 4: Simple HTTP Server (Python 2)
```bash
cd demo
python -m SimpleHTTPServer 8000
```

## Testing Collaboration

1. Open the demo in two browser tabs (or browsers)
2. Type in one tab and see it appear in the other in real-time
3. Select text to see remote selections highlighted
4. Move your cursor to see remote cursors with user labels
5. Each user has a different colored cursor and selection

## What's Included

- ✅ Real-time collaborative editing
- ✅ Remote cursor tracking with user labels
- ✅ Remote selection highlighting
- ✅ Connection status indicator
- ✅ Active user count
- ✅ Shareable room URLs (via hash)

## Files

- `index.html` - Complete demo with CDN imports (no build required!)
- `y-vditor.js` - Pre-built library bundle
- `y-vditor.js.map` - Source map for debugging

## Notes

This demo uses CDN imports for all dependencies:
- Vditor from jsdelivr CDN
- Yjs from jsdelivr CDN  
- y-websocket from jsdelivr CDN
- Local y-vditor.js bundle

The demo connects to the public Yjs WebSocket server at `wss://demos.yjs.dev` for collaboration.
