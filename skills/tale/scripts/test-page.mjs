#!/usr/bin/env node
// teste-pagina.mjs <index.html>: opens the page in headless Chrome and checks arrow, touch (pointer swipe), buttons, auto mode, rough sketches, no network.
import { createRequire } from 'node:module'
import { resolve, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { readdirSync } from 'node:fs'
import { homedir } from 'node:os'
const require = createRequire(resolve(process.env.TALE_HYPERFRAMES_DIR || resolve(homedir(), '.cache/dna-tale/hyperframes'), 'package.json'))
const puppeteer = require('puppeteer-core')
const root = process.env.HOME + '/.cache/puppeteer/chrome-headless-shell/'
const ver = readdirSync(root).sort().pop()
const exe = `${root}${ver}/chrome-headless-shell-mac-arm64/chrome-headless-shell`

const page_ = resolve(process.argv[2])
const browser = await puppeteer.launch({ executablePath: exe, args: ['--no-sandbox'] })
const page = await browser.newPage()
await page.setViewport({ width: 1100, height: 760 })
const errors = [], remote = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
page.on('request', (r) => { if (!/^(file|data|blob):/.test(r.url())) remote.push(r.url()) })
await page.goto(pathToFileURL(page_).href)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const count = () => page.$eval('#count', (e) => e.textContent)
const res = []
const ok = (name, cond, extra = '') => { res.push(cond); console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra ? ' (' + extra + ')' : '')) }
const total = await page.evaluate(() => D.scenes.length)
ok('start on scene 1', (await count()) === `1 / ${total}`, await count())
await page.keyboard.press('ArrowRight'); await sleep(300)
ok('ArrowRight -> 2', (await count()) === `2 / ${total}`, await count())
await page.keyboard.press('ArrowLeft'); await sleep(300)
ok('ArrowLeft -> 1', (await count()) === `1 / ${total}`, await count())
const swipe = async (dx) => { // real pointer events at the page level (what touch produces)
  await page.mouse.move(600, 400); await page.mouse.down(); await page.mouse.move(600 + dx, 400, { steps: 4 }); await page.mouse.up(); await sleep(300)
}
await swipe(-150)
ok('swipe left (touch/pointer) -> 2', (await count()) === `2 / ${total}`, await count())
await swipe(150)
ok('swipe right -> 1', (await count()) === `1 / ${total}`, await count())
await page.click('#next'); await sleep(300)
ok('button next -> 2', (await count()) === `2 / ${total}`, await count())
await page.click('#prev'); await sleep(300)
// auto: shorten scene 1 and 2 so the test is quick
await page.evaluate(() => { D.scenes[0].duration = 1; D.scenes[1].duration = 1 })
await page.click('#auto'); await sleep(2800)
const autoCount = await count()
ok('auto advanced by itself', autoCount !== `1 / ${total}`, autoCount)
const label = await page.$eval('#auto', (e) => e.textContent)
ok('auto button shows stop state', label.includes('■'), label)
await page.click('#auto')
const sketches = await page.evaluate(() => document.querySelectorAll('svg.rs path').length)
ok('rough sketches drawn', sketches > 0, sketches + ' paths')
await page.screenshot({ path: resolve(dirname(page_), 'test-page.png') })
ok('no network (offline)', remote.length === 0, remote.join(','))
ok('no console errors', errors.length === 0, errors.join(' | '))
await browser.close()
process.exit(res.every(Boolean) ? 0 : 1)
