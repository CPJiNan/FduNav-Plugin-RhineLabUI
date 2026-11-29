import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {fileURLToPath, pathToFileURL} from 'node:url'
import {copyFile} from 'node:fs/promises'

const root = fileURLToPath(new URL('..', import.meta.url))
const host = resolve(root, '../FduNav-Desktop')
const hostRequire = createRequire(resolve(host, 'package.json'))
const {build} = await import(pathToFileURL(hostRequire.resolve('vite')).href)
const output = resolve(root, 'dist')

await build({
    root,
    configFile: false,
    base: './',
    resolve: {
        alias: {
            '@host': resolve(host, 'src'),
            react: resolve(host, 'node_modules/react'),
            'react-dom': resolve(host, 'node_modules/react-dom')
        }
    },
    build: {
        outDir: output,
        emptyOutDir: true,
        target: 'chrome140',
        cssTarget: 'chrome140',
        rolldownOptions: {
            output: {
                comments: false
            }
        }
    }
})

await Promise.all([
    copyFile(resolve(root, 'plugin.json'), resolve(output, 'plugin.json')),
    copyFile(resolve(root, 'LICENSE'), resolve(output, 'LICENSE'))
])