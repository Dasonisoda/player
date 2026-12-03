// Keyboard shortcuts for a player, opt-in: nothing listens until a page calls bindKeys(). The digits show the model's
// expressions by their hotkeys (format 4's `hotkey`, "1" to "9"; a model with none: its expressions in order), 0 goes
// back to none, and letters the page picks play actions. For Player and BodyPlayer alike. This entry imports nothing
// of the player: it only calls what the player it is given has.

/** the actions a key may play (see act()) */
const ACTIONS = ['nod', 'shake', 'tilt', 'hop', 'shy'] as const
/** an action a key may play */
export type KeyAction = (typeof ACTIONS)[number]

/** what bindKeys() uses of a player: a Player or a BodyPlayer */
export interface KeyPlayer {
  readonly expressions: readonly { id: string; hotkey?: string }[]
  /** the character loaded: a new one starts on no expression */
  readonly model: unknown
  setExpression(id: string | null): boolean
  act(action: KeyAction): void
}

export interface BindKeysOptions {
  /** where to listen for keydown (default `window`) */
  target?: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>
  /** the digits for expressions: 1–9 show one (the one these keys showed, pressed again: back to none), 0 none.
   *  Default true; false leaves the digits alone */
  expressions?: boolean
  /** a key (one character; letters in either case) for each action it plays, e.g. `{ q: 'nod', w: 'shake' }` */
  actions?: Record<string, KeyAction>
}

/** the element a key goes to while someone types: those keys are theirs, not the character's */
function typing(target: unknown): boolean {
  const t = target as { tagName?: string; isContentEditable?: boolean } | null
  return !!t && (t.isContentEditable === true || /^(INPUT|TEXTAREA|SELECT)$/i.test(t.tagName ?? ''))
}

/** Listens for keys on `target` (default `window`) and drives the player with them; returns the function that stops it.
 *  Repeats while a key is held, keys with Ctrl, Meta or Alt, and keys typed into a field are left alone. */
export function bindKeys(player: KeyPlayer, options: BindKeysOptions = {}): () => void {
  const target = options.target ?? globalThis
  const digits = options.expressions !== false
  const actions = new Map<string, KeyAction>()
  for (const [key, action] of Object.entries(options.actions ?? {})) {
    if (key.length !== 1 || key.trim() === '') throw new TypeError(`LivLiv: bindKeys takes one character per key, not "${key}"`)
    if (!(ACTIONS as readonly string[]).includes(action)) throw new TypeError(`LivLiv: bindKeys: "${action}" is not an action (${ACTIONS.join(', ')})`)
    if (digits && /^[0-9]$/.test(key)) throw new TypeError(`LivLiv: bindKeys: "${key}" is an expression key (expressions: false frees the digits)`)
    actions.set(key.toLowerCase(), action)
  }
  // the expression these keys showed last, and for which character (a new one starts on none)
  let shown: string | null = null, of: unknown = player.model
  const show = (id: string | null) => { if (player.setExpression(id)) shown = id }

  const onKey = (event: Event) => {
    const e = event as KeyboardEvent
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.isComposing || e.defaultPrevented) return
    if (typing(e.composedPath?.()[0] ?? e.target)) return
    const key = e.key?.length === 1 ? e.key.toLowerCase() : ''
    if (digits && /^[0-9]$/.test(key)) {
      if (player.model !== of) { of = player.model; shown = null }
      if (key === '0') return show(null)
      const list = player.expressions
      const ex = list.some((x) => x.hotkey) ? list.find((x) => x.hotkey === key) : list[Number(key) - 1]
      if (ex) show(shown === ex.id ? null : ex.id)
      return
    }
    const action = actions.get(key)
    if (action) player.act(action)
  }
  target.addEventListener('keydown', onKey)
  let bound = true
  return () => { if (bound) { bound = false; target.removeEventListener('keydown', onKey) } }
}
