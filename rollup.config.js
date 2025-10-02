import resolve from '@rollup/plugin-node-resolve'
import commonjs from '@rollup/plugin-commonjs'
import terser from '@rollup/plugin-terser'

export default [
  // Unminified version - bundle everything except vditor
  {
    input: 'src/index-bundle.js',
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
  // Minified version
  {
    input: 'src/index-bundle.js',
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
  }
]
