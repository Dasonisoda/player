// bindKeys (@livliv-dev/player/keys) on a fake event target and a fake player: which key shows what, the keys it leaves
// alone, the actions map and its checks, and unbinding. Then the built entry: standalone (no shared chunk) and small.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'
import { bindKeys, type KeyAction } from '../src/keys.ts'

type Listener = (e: Event) => void
function fakeTarget() {
  const listeners = new Set<Listener>()
  return {
    listeners,
    addEventListener: (type: string, fn: Listener) => { assert.equal(type, 'keydown'); listeners.add(fn) },
    removeEventListener: (type: string, fn: Listener) => { assert.equal(type, 'keydown'); listeners.delete(fn) },
    press(key: string, more: Record<string, unknown> = {}) {
      for (const fn of [...listeners]) fn({ type: 'keydown', key, repeat: false, ctrlKey: false, metaKey: false, altKey: false, target: null, ...more } as unknown as Event)
    },
  }
}
/** a player as bindKeys sees one; `load` swaps the character (a new `model`, on no expression) */
function fakePlayer(expressions: { id: string; hotkey?: string }[]) {
  const calls: string[] = []
  const p = {
    calls,
    expressions,
    model: {} as unknown,
    setExpression(id: string | null) {
      if (id !== null && !p.expressions.some((e) => e.id === id)) return false
      calls.push(`expr ${id}`); return true
    },
    act(a: KeyAction) { calls.push(`act ${a}`) },
    load(next: { id: string; hotkey?: string }[]) { p.expressions = next; p.model = {} },
  }
  return p
}
const FOUR = [{ id: 'smile', hotkey: '1' }, { id: 'shy', hotkey: '2' }, { id: 'angry', hotkey: '3' }, { id: 'sad', hotkey: '4' }]

test('keys: a digit shows the expression with that hotkey, pressed again clears it, 0 clears', () => {
  const t = fakeTarget(), p = fakePlayer([{ id: 'x_wink', hotkey: '5' }, ...FOUR])
  bindKeys(p, { target: t })
  t.press('2'); t.press('5'); t.press('5'); t.press('3'); t.press('0'); t.press('9')
  assert.deepEqual(p.calls, ['expr shy', 'expr x_wink', 'expr null', 'expr angry', 'expr null'])
})

test('keys: a model with no hotkeys takes its expressions in order', () => {
  const t = fakeTarget(), p = fakePlayer([{ id: 'smile' }, { id: 'shy' }])
  bindKeys(p, { target: t })
  t.press('2'); t.press('1'); t.press('3')
  assert.deepEqual(p.calls, ['expr shy', 'expr smile'])
})

test('keys: a new character starts on none, so its digit shows, not clears', () => {
  const t = fakeTarget(), p = fakePlayer(FOUR)
  bindKeys(p, { target: t })
  t.press('1'); p.load(FOUR); t.press('1'); t.press('1')
  assert.deepEqual(p.calls, ['expr smile', 'expr smile', 'expr null'])
})

test('keys: repeats, Ctrl / Meta / Alt, composition and typing in a field are left alone', () => {
  const t = fakeTarget(), p = fakePlayer(FOUR)
  bindKeys(p, { target: t, actions: { q: 'nod' } })
  t.press('1', { repeat: true }); t.press('1', { ctrlKey: true }); t.press('1', { metaKey: true }); t.press('q', { altKey: true })
  t.press('1', { isComposing: true }); t.press('1', { defaultPrevented: true })
  for (const tagName of ['INPUT', 'TEXTAREA', 'SELECT', 'input']) t.press('1', { target: { tagName } })
  t.press('q', { target: { tagName: 'DIV', isContentEditable: true } })
  t.press('1', { target: { tagName: 'DIV' }, composedPath: () => [{ tagName: 'INPUT' }] })  // a field in a shadow root
  assert.deepEqual(p.calls, [])
  t.press('1', { shiftKey: true, target: { tagName: 'BUTTON' } })
  assert.deepEqual(p.calls, ['expr smile'])
})

test('keys: actions, in either case; the map is checked', () => {
  const t = fakeTarget(), p = fakePlayer(FOUR)
  bindKeys(p, { target: t, actions: { q: 'nod', W: 'shake', e: 'tilt', r: 'hop', t: 'shy' } })
  t.press('q'); t.press('Q'); t.press('w'); t.press('e'); t.press('r'); t.press('t'); t.press('y'); t.press('Enter')
  assert.deepEqual(p.calls, ['act nod', 'act nod', 'act shake', 'act tilt', 'act hop', 'act shy'])
  assert.throws(() => bindKeys(p, { target: t, actions: { q: 'away' as KeyAction } }), /not an action/)
  assert.throws(() => bindKeys(p, { target: t, actions: { qq: 'nod' } }), /one character/)
  assert.throws(() => bindKeys(p, { target: t, actions: { ' ': 'nod' } }), /one character/)
  assert.throws(() => bindKeys(p, { target: t, actions: { 1: 'nod' } }), /expression key/)
})

test('keys: expressions: false leaves the digits alone, and frees them for actions', () => {
  const t = fakeTarget(), p = fakePlayer(FOUR)
  bindKeys(p, { target: t, expressions: false, actions: { 1: 'nod' } })
  t.press('1'); t.press('2'); t.press('0')
  assert.deepEqual(p.calls, ['act nod'])
})

test('keys: the returned function stops listening, and may be called twice', () => {
  const t = fakeTarget(), p = fakePlayer(FOUR)
  const unbind = bindKeys(p, { target: t, actions: { q: 'nod' } })
  assert.equal(t.listeners.size, 1)
  unbind(); unbind()
  assert.equal(t.listeners.size, 0)
  t.press('1'); t.press('q')
  assert.deepEqual(p.calls, [])
})

test('keys: the built entry stands alone (no shared chunk, no import) and stays small', (t) => {
  const file = new URL('../dist/keys.js', import.meta.url)
  if (!fs.existsSync(file)) return t.skip('build first (npm run build)')
  const code = fs.readFileSync(file, 'utf8')
  assert.doesNotMatch(code, /\bimport\b|chunks\//, 'keys.js imports nothing')
  assert.ok(code.length < 2048, `keys.js is ${code.length} bytes`)
  const index = fs.readFileSync(new URL('../dist/index.js', import.meta.url), 'utf8')
  assert.doesNotMatch(index, /bindKeys/, 'the core entry does not carry the key helper')
})

test('keys: importing the built entry listens to nothing (only bindKeys does)', async (t) => {
  const file = new URL('../dist/keys.js', import.meta.url)
  if (!fs.existsSync(file)) return t.skip('build first (npm run build)')
  const added: string[] = [], g = globalThis as { addEventListener?: unknown }, before = g.addEventListener
  g.addEventListener = (type: string) => { added.push(type) }
  try {
    const m = await import(file.href)
    assert.equal(typeof m.bindKeys, 'function')
  } finally { g.addEventListener = before }
  assert.deepEqual(added, [])
})
