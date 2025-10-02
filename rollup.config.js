import resolve from '@rollup/plugin-node-resolve'
import commonjs from '@rollup/plugin-commonjs'
import terser from '@rollup/plugin-terser'

export default [
  // Y-Core bundle - YJS + WebsocketProvider only
  {
    input: 'src/y-core.js',
    output: {
      file: 'dist/y-core.js',
      format: 'iife',
      name: 'YCore',
      sourcemap: true
    },
    plugins: [
      resolve({
        browser: true
      }),
      commonjs()
    ]
  },
  // Y-Core minified
  {
    input: 'src/y-core.js',
    output: {
      file: 'dist/y-core.min.js',
      format: 'iife',
      name: 'YCore',
      sourcemap: true
    },
    plugins: [
      resolve({
        browser: true
      }),
      commonjs(),
      terser()
    ]
  },
  // VditorBinding standalone
  {
    input: 'src/y-vditor-standalone.js',
    output: {
      file: 'dist/y-vditor.js',
      format: 'iife',
      name: 'YVditor',
      sourcemap: true,
      globals: {
        'vditor': 'Vditor'
      }
    },
    external: ['vditor'],
    plugins: [
      resolve({
        browser: true
      }),
      commonjs()
    ]
  },
  // VditorBinding standalone minified
  {
    input: 'src/y-vditor-standalone.js',
    output: {
      file: 'dist/y-vditor.min.js',
      format: 'iife',
      name: 'YVditor',
      sourcemap: true,
      globals: {
        'vditor': 'Vditor'
      }
    },
    external: ['vditor'],
    plugins: [
      resolve({
        browser: true
      }),
      commonjs(),
      terser()
    ]
  },
  // Full bundle - everything together (backward compatibility)
  {
    input: 'src/y-vditor-bundle.js',
    output: {
      file: 'dist/y-vditor-bundle.js',
      format: 'iife',
      name: 'YVditor',
      sourcemap: true,
      globals: {
        'vditor': 'Vditor'
      }
    },
    external: ['vditor'],
    plugins: [
      resolve({
        browser: true
      }),
      commonjs()
    ]
  },
  // Full bundle minified
  {
    input: 'src/y-vditor-bundle.js',
    output: {
      file: 'dist/y-vditor-bundle.min.js',
      format: 'iife',
      name: 'YVditor',
      sourcemap: true,
      globals: {
        'vditor': 'Vditor'
      }
    },
    external: ['vditor'],
    plugins: [
      resolve({
        browser: true
      }),
      commonjs(),
      terser()
    ]
  }
]
