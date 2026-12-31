import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { cmd } from 'web-ext'

// Only the temporary copy of the extension includes the test driver.
test('recently closed tabs in Firefox', { timeout: 60000 }, async t => {
  const sourceDir = await mkdtemp(join(tmpdir(), 'nto-test-'))
  t.after(() => rm(sourceDir, { recursive: true, maxRetries: 3 }))
  await cp(new URL('../src/', import.meta.url), sourceDir, { recursive: true })

  const resultPath = '/' + randomUUID()
  const server = createServer((req, res) => {
    if (req.method === 'POST' && req.url === resultPath) {
      res.setHeader('Access-Control-Allow-Origin', '*')
      let message = ''
      req.on('data', chunk => { message += chunk })
      req.on('end', () => {
        res.end()
        server.emit('result', message)
      })
    }
    else {
      res.setHeader('Content-Type', 'text/html; charset=utf-8')
      res.end(req.url.endsWith('/start') ? '<title>First page</title>' : '<title>Sample &lt;em&gt;tab&lt;/em&gt;</title>')
    }
  })
  t.after(() => server.close())
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const origin = 'http://127.0.0.1:' + server.address().port
  const result = once(server, 'result')

  const manifestPath = join(sourceDir, 'manifest.json')
  const manifest = JSON.parse(await readFile(manifestPath))
  manifest.background.scripts.push('test.js')
  await writeFile(manifestPath, JSON.stringify(manifest))
  const script = await readFile(new URL('recently-closed.js', import.meta.url), 'utf8')
  await writeFile(join(sourceDir, 'test.js'), script.replace('__RESULT_URL__', origin + resultPath))

  const runner = await cmd.run({
    sourceDir,
    firefox: process.env.FIREFOX_BINARY,
    args: ['-headless'],
    noReload: true,
    noInput: true
  })
  t.after(() => runner.exit())

  const [error] = await result
  if (error) throw new Error(error)
})
