import { build } from 'esbuild'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const local = (path) => new URL(path, import.meta.url)
const source = (name) => readFile(local('src/' + name), 'utf8')
const { outputFiles } = await build({
  entryPoints: [fileURLToPath(local('src/viewer.js'))],
  bundle: true,
  minify: true,
  write: false,
  format: 'iife',
  target: 'es2020',
  legalComments: 'inline',
})

// Embed the renderer, textures, geometry and UI so the model works offline.
const license = await readFile(new URL('../LICENSE', import.meta.resolve('three')), 'utf8')
const css = await Promise.all(['studio.css', 'cinema.css', 'site.css'].map(source))
const banner = await source('repository.html')
const controls = await source('cinema.html')
const page = (await source('viewer.html'))
  .replace('/* finish */', () => css.join('\n'))
  .replace('<!-- repository -->', () => banner)
  .replace('<!-- showcase -->', () => controls)
  .replace('/* bundle */', () => '/*\n' + license + '\n*/\n' + outputFiles[0].text)

await mkdir(local('docs/'), { recursive: true })
await writeFile(local('docs/three-license.txt'), license)
await writeFile(local('docs/index.html'), page)
console.log('Built docs/index.html')
