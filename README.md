# y-vditor

A [Yjs](https://github.com/yjs/yjs) binding for [Vditor](https://github.com/Vanessa219/vditor) editor. 
Currently, it only supports the instant rendering (IR) mode. Real-time cursor and selection tracking have been implemented. The binding is structured to follow the [other bindings](https://docs.yjs.dev/ecosystem/editor-bindings).

- See `dist/y-vditor.js` and `dist/y-vditor.min.js` for the built library.
- For demo, serve and access `demo/index.html`
- Run `npm install` to install the dependencies and `npm run build:browser` to build the library from source.
- For testing, serve and access `tests/test.html`.




## Bundle Options

Y-Vditor provides two ways of loading the library:

### Option 1: Core + Binding

Load the Y-Core bundle and VditorBinding separately. The Y-Core bundle is created to avoid the [version mismatch issue](https://github.com/ueberdosis/hocuspocus/issues/753) (between Yjs and Y-websocket). You are welcome to use your own version.

```html
<!-- Load Y-Core bundle (YJS + WebsocketProvider) -->
<script src="dist/y-core.min.js"></script>
<!-- Load VditorBinding -->
<script src="dist/y-vditor.min.js"></script>
<!-- Load Vditor -->
<script src="path/to/vditor.min.js"></script>

<script>
  // Access YJS through YCore global
  const ydoc = new YCore.Y.Doc()
  const provider = new YCore.WebsocketProvider('wss://demos.yjs.dev', 'my-room', ydoc)
  const ytext = ydoc.getText('vditor')
  const vditorInstance = new Vditor(...)
  
  // VditorBinding available through YVditor global
  const binding = new YVditor.VditorBinding(ytext, vditorInstance, provider.awareness)
</script>
```

**Files:** `y-core.min.js` + `y-vditor.min.js`  
**Globals:** `YCore` + `YVditor`  

### Option 2: Everything Bundle (Simplest setup)

Load everything in one bundle for the quickest setup. This is the "just works" option for new projects.

```html
<!-- Load Vditor -->
<script src="path/to/vditor.min.js"></script>
<!-- Everything in one bundle -->
<script src="dist/y-vditor-bundle.min.js"></script>

<script>
  // Everything available through YVditor global
  const ydoc = new YVditor.Y.Doc()
  const provider = new YVditor.WebsocketProvider('wss://demos.yjs.dev', 'my-room', ydoc)
  const ytext = ydoc.getText('vditor')
  const vditorInstance = new Vditor(...)
  const binding = new YVditor.VditorBinding(ytext, vditorInstance, provider.awareness)
</script>
```


### Summary

| Bundle | Global Name | Contains | External Dependencies |
|--------|-------------|----------|----------------------|
| y-core | `YCore` | Y, WebsocketProvider | None |
| y-vditor | `YVditor` | VditorBinding | Vditor, YJS (separate) |
| y-vditor-bundle | `YVditor` | Y, WebsocketProvider, VditorBinding | Vditor only |




### Important: IR Mode Requirement

The `y-vditor` binding **only works with IR mode**. It will throw an error if you try to use it with other modes.

**Why IR mode only?**
- IR mode provides direct DOM access needed for cursor tracking
- Consistent content structure for path-based cursor resolution
- Other modes (WYSIWYG, SV) have different DOM structures




## Key Implementation Details

### Blank Line Preservation

The binding automatically inserts zero-width spaces (`\u200B`) to preserve blank lines in the editor.

### Cursor Position Serialization

Cursor positions are serialized as DOM path arrays, making them stable across document changes:

```javascript
{
  anchor: { path: [-1, 2, 1, 0], offset: 5 },
  head: { path: [-1, 2, 1, 0], offset: 10 },
  ts: 1696234567890
}
```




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




## Known Limitations

1. **IR Mode Only**: Does not support WYSIWYG or SV modes
2. **Cursor on newlines**: The cursor does not appear on empty lines for your peers until they edit, which triggers a full sync.




## Disclaimer and License

A major part of the codebase is generated using AI. The y-Vditor part of the code thereby will assume a [Creative Commons Zero (CC0) license](https://creativecommons.org/public-domain/cc0/). For all other components, please see their respective license. You may find the [Related Projects](#related-projects) section below useful for that purpose.




## Related Projects

- [yjs](https://github.com/yjs/yjs) - CRDT framework
- [y-websocket](https://github.com/yjs/y-websocket) - WebSocket provider
- [vditor](https://github.com/Vanessa219/vditor) - Markdown editor
