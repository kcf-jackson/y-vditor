# CDN Usage

## Using y-vditor via CDN (IIFE/UMD)

For simple setups, you can load y-vditor directly from a CDN using script tags.

### Example

```html
<!DOCTYPE html>
<html>
<head>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/vditor@3/dist/index.css" />
</head>
<body>
  <div id="editor"></div>

  <!-- Load dependencies -->
  <script src="https://cdn.jsdelivr.net/npm/vditor@3/dist/index.min.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/yjs@13/dist/yjs.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/y-websocket@3/dist/y-websocket.js"></script>
  
  <!-- Load y-vditor -->
  <script src="https://cdn.jsdelivr.net/npm/y-vditor@1/dist/y-vditor.min.js"></script>
  
  <script>
    // All libraries are available globally
    const ydoc = new Y.Doc()
    const provider = new Y.WebsocketProvider('wss://demos.yjs.dev', 'my-room', ydoc)
    const ytext = ydoc.getText('markdown')
    
    const vditor = new Vditor('editor', {
      mode: 'ir',  // IR mode required
      after() {
        const binding = new YVditor.VditorBinding(
          ytext,
          vditor,
          provider.awareness
        )
      }
    })
  </script>
</body>
</html>
```

## Using ES Modules with Import Maps (Recommended)

For modern browsers, use ES modules with import maps:

```html
<!DOCTYPE html>
<html>
<head>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/vditor@3/dist/index.css" />
  
  <script type="importmap">
    {
      "imports": {
        "vditor": "https://cdn.jsdelivr.net/npm/vditor@3.11.2/+esm",
        "yjs": "https://cdn.jsdelivr.net/npm/yjs@13/+esm",
        "y-websocket": "https://cdn.jsdelivr.net/npm/y-websocket@3/+esm"
      }
    }
  </script>
</head>
<body>
  <div id="editor"></div>

  <script type="module">
    import Vditor from 'vditor'
    import * as Y from 'yjs'
    import { WebsocketProvider } from 'y-websocket'
    import { VditorBinding } from './src/y-vditor.js'  // Local file
    
    const ydoc = new Y.Doc()
    const provider = new WebsocketProvider('wss://demos.yjs.dev', 'my-room', ydoc)
    const ytext = ydoc.getText('markdown')
    
    const vditor = new Vditor('editor', {
      mode: 'ir',
      after() {
        const binding = new VditorBinding(ytext, vditor, provider.awareness)
      }
    })
  </script>
</body>
</html>
```

## Notes

- **IR mode only**: y-vditor only supports Vditor's IR (Instant Rendering) mode
- **Import maps**: Supported in modern browsers (Chrome 89+, Firefox 108+, Safari 16.4+)
- **CDN scripts**: Use jsdelivr or unpkg for reliable CDN hosting Guide for y-vditor

## Yes! You can use y-vditor as a plain JS file via CDN

After building the browser bundle, y-vditor can be loaded directly in the browser without any bundler!

## Quick Answer

### Step 1: Build the Browser Bundle

```bash
cd y-vditor
npm install  # Install esbuild
npm run build:browser
```

This creates:
- `dist/y-vditor.js` (78KB, unminified with sourcemap)
- `dist/y-vditor.min.js` (30KB, minified)

### Step 2: Use in HTML

```html
<!DOCTYPE html>
<html>
<head>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/vditor@3.11.2/dist/index.css" />
</head>
<body>
  <div id="editor"></div>

  <!-- Load dependencies -->
  <script src="https://cdn.jsdelivr.net/npm/vditor@3.11.2/dist/index.min.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/yjs@13/dist/yjs.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/y-websocket@3/dist/y-websocket.js"></script>
  
  <!-- Load y-vditor bundle -->
  <script src="path/to/y-vditor/dist/y-vditor.min.js"></script>
  
  <script>
    // Create Yjs document
    const ydoc = new Y.Doc()
    const ytext = ydoc.getText('content')
    const provider = new Y.WebsocketProvider('wss://demos.yjs.dev', 'my-room', ydoc)
    
    // Initialize Vditor
    const vditor = new Vditor('editor', {
      mode: 'ir',
      after() {
        // Use YVditor global
        const binding = new YVditor.VditorBinding(ytext, vditor, provider.awareness)
        console.log('✅ Ready!')
      }
    })
  </script>
</body>
</html>
```


## Complete Example

See [`examples/cdn-usage.html`](../examples/cdn-usage.html) for a working example.

### Run the Example

```bash
# From project root
cd /workspaces/codespaces-blank

# Option 1: Simple HTTP server
python3 -m http.server 8080
# Then open: http://localhost:8080/examples/cdn-usage.html

# Option 2: Use Parcel (if available)
npx parcel examples/cdn-usage.html
```

## Global Variables Available

After loading the scripts, these globals are available:

```javascript
// From Vditor CDN
window.Vditor

// From Yjs CDN
window.Y
window.Y.Doc
window.Y.Text
window.Y.WebsocketProvider

// From y-vditor bundle
window.YVditor
window.YVditor.VditorBinding
```

## CDN Options for Hosting

### Option 1: jsDelivr (Recommended for npm packages)

After publishing to npm:
```html
<script src="https://cdn.jsdelivr.net/npm/y-vditor@1.0.0/dist/y-vditor.min.js"></script>
```

### Option 2: unpkg

After publishing to npm:
```html
<script src="https://unpkg.com/y-vditor@1.0.0/dist/y-vditor.min.js"></script>
```

### Option 3: Your Own Server/CDN

Upload `dist/y-vditor.min.js` to your server:
```html
<script src="https://your-domain.com/js/y-vditor.min.js"></script>
```

### Option 4: GitHub Pages

1. Push to GitHub
2. Enable GitHub Pages
3. Use raw URL:
```html
<script src="https://yourusername.github.io/y-vditor/dist/y-vditor.min.js"></script>
```

## Building for CDN

### Development Build
```bash
npm run build:browser
```

Creates both:
- `y-vditor.js` - Readable, with sourcemaps
- `y-vditor.min.js` - Minified for production

### What Gets Bundled?

**Included (bundled):**
- ✅ `diff-match-patch` (dependency)
- ✅ All y-vditor code

**External (expected globally):**
- ⚠️ `vditor` - Must load from CDN
- ⚠️ `yjs` - Must load from CDN
- ⚠️ `y-websocket` - Must load from CDN

This keeps the bundle small (30KB minified) and prevents duplicate libraries.

## Loading Order Matters!

```html
<!-- 1. Load Vditor first (provides global Vditor) -->
<script src="https://cdn.jsdelivr.net/npm/vditor@3/dist/index.min.js"></script>

<!-- 2. Load Yjs (provides global Y) -->
<script src="https://cdn.jsdelivr.net/npm/yjs@13/dist/yjs.js"></script>

<!-- 3. Load y-websocket (provides Y.WebsocketProvider) -->
<script src="https://cdn.jsdelivr.net/npm/y-websocket@3/dist/y-websocket.js"></script>

<!-- 4. Load y-vditor last (needs Y to be available) -->
<script src="path/to/y-vditor/dist/y-vditor.min.js"></script>

<!-- 5. Now you can use it -->
<script>
  // All globals are ready: Vditor, Y, YVditor
</script>
```

## File Sizes

```
y-vditor.js         78KB  (unminified, readable)
y-vditor.min.js     30KB  (minified, production)
y-vditor.js.map     146KB (sourcemap for debugging)
y-vditor.min.js.map 146KB (sourcemap for debugging)
```

## Differences: ES Module vs CDN Bundle

| Feature | ES Module (`import`) | CDN Bundle (`<script>`) |
|---------|---------------------|-------------------------|
| **Loading** | `import { VditorBinding } from 'y-vditor'` | `<script src="...">` |
| **Access** | Named import | `YVditor.VditorBinding` |
| **Dependencies** | Auto-resolved by bundler | Must load manually |
| **Build Required** | No (bundler handles it) | Yes (`npm run build:browser`) |
| **Use Case** | Modern apps with bundlers | Direct browser usage |
| **Browser Support** | Needs bundler | Works everywhere |

## Testing the CDN Build

### 1. Build It
```bash
cd y-vditor
npm run build:browser
```

### 2. Test Locally
```bash
# Start a server from project root
python3 -m http.server 8080

# Open in browser
http://localhost:8080/examples/cdn-usage.html
```

### 3. Test in Multiple Tabs
Open the same URL in 2+ browser tabs to test collaboration!

## Updating the CDN Bundle

When you change y-vditor source code:

```bash
# 1. Make your changes to y-vditor.js

# 2. Rebuild
cd y-vditor
npm run build:browser

# 3. Test
# Open examples/cdn-usage.html in browser

# 4. Reload browser to see changes
```

## Publishing to CDN

### Automatic via npm

When you publish to npm, the bundle is included:

```bash
cd y-vditor
npm run build:browser  # Creates dist/
npm publish            # Uploads everything including dist/
```

Then anyone can use:
```html
<script src="https://cdn.jsdelivr.net/npm/y-vditor/dist/y-vditor.min.js"></script>
```

### Manual Upload

1. Build: `npm run build:browser`
2. Upload `dist/y-vditor.min.js` to your CDN
3. Use your CDN URL:
```html
<script src="https://your-cdn.com/y-vditor.min.js"></script>
```

## Advanced: Custom Build Config

Edit `y-vditor/build-browser.js` to customize:

```javascript
const buildConfig = {
  entryPoints: ['index.js'],
  bundle: true,
  format: 'iife',           // or 'esm' for ES modules
  globalName: 'YVditor',    // Change global name
  external: ['vditor', 'yjs'], // Keep these external
  minify: false,            // or true for minification
  sourcemap: true,          // Generate sourcemaps
  target: ['es2020'],       // Browser target
}
```

## Troubleshooting

### "YVditor is not defined"

**Cause:** Bundle not loaded or loaded before dependencies.

**Solution:** Check loading order:
```html
<!-- Dependencies first -->
<script src="vditor.js"></script>
<script src="yjs.js"></script>
<!-- Then y-vditor -->
<script src="y-vditor.min.js"></script>
```

### "Y is not defined"

**Cause:** Yjs CDN not loaded.

**Solution:**
```html
<script src="https://cdn.jsdelivr.net/npm/yjs@13/dist/yjs.js"></script>
```

### "Cannot find module 'diff-match-patch'"

**Cause:** Build failed or incomplete.

**Solution:**
```bash
cd y-vditor
npm install  # Install esbuild
npm run build:browser
```

### Bundle is too large

The bundle includes `diff-match-patch` (needed for efficient text syncing). 30KB minified is reasonable.

To analyze:
```bash
# Install esbuild analyzer
npm install -D esbuild-analyzer

# Check what's in the bundle
npx esbuild-analyzer dist/y-vditor.js
```

## ES Module Alternative (Modern Browsers)

If you only support modern browsers, you can use ES modules directly:

```html
<script type="importmap">
{
  "imports": {
    "yjs": "https://cdn.jsdelivr.net/npm/yjs@13/+esm",
    "vditor": "https://cdn.jsdelivr.net/npm/vditor@3/+esm",
    "diff-match-patch": "https://cdn.jsdelivr.net/npm/diff-match-patch@1/+esm"
  }
}
</script>

<script type="module">
  import { VditorBinding } from './y-vditor/index.js'
  // Use ES modules directly, no build needed!
</script>
```

**Pros:**
- ✅ No build step
- ✅ Native browser modules

**Cons:**
- ❌ Only works in modern browsers
- ❌ Import maps not supported everywhere
- ❌ Slightly slower (more HTTP requests)

## Summary

| Question | Answer |
|----------|--------|
| Can y-vditor be used via CDN? | ✅ **Yes!** After running `npm run build:browser` |
| Do I need to build it? | ✅ Yes, run `npm run build:browser` to create the bundle |
| What file do I use? | `dist/y-vditor.min.js` (30KB) |
| What global does it create? | `YVditor.VditorBinding` |
| Do I need a bundler? | ❌ No! Works directly in browser |
| What dependencies? | Vditor, Yjs, y-websocket (load from CDN) |

## Quick Start Checklist

- [ ] `cd y-vditor`
- [ ] `npm install` (installs esbuild)
- [ ] `npm run build:browser` (creates dist/)
- [ ] Open `examples/cdn-usage.html` in browser
- [ ] See it working! 🎉

Ready to use y-vditor without any bundler! 🚀
