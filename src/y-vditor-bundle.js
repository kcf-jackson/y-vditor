/**
 * Bundle entry point - exports everything needed
 */
import * as Y from 'yjs'
import { WebsocketProvider } from 'y-websocket'
import { VditorBinding } from './y-vditor.js'

// Export everything
export { VditorBinding, Y, WebsocketProvider }
