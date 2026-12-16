/** The letter or name of a pressed key, whatever the keyboard's alphabet: with a Russian layout the N key gives "т", but
 * its place on the keyboard still says which one it is. */
export function keyName(e: KeyboardEvent): string {
  if (/^[a-z]$/i.test(e.key)) return e.key.toLowerCase();
  if (e.key.length === 1 && /^Key[A-Z]$/.test(e.code)) return e.code.slice(3).toLowerCase();
  return e.key;
}

/** Whether what's typed goes into a text field. */
export const isTyping = (target: EventTarget | null) =>
  target instanceof Element && target.matches("input:not([type='checkbox'], [type='radio'], [type='range']), textarea, select");

export const hasModifier = (e: KeyboardEvent) => e.ctrlKey || e.metaKey || e.altKey;
