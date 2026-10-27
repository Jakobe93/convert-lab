// Keyboard helpers the screens share: their own shortcuts stay off while a field has the keys.
export function isTyping(e: KeyboardEvent): boolean {
  return e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
}

/** The id one row up or down from `current` (arrows browse a list). */
export function browse<T>(items: T[], current: string, id: (t: T) => string, down: boolean): string {
  const at = items.findIndex((t) => id(t) === current);
  const next = items[Math.max(0, Math.min(items.length - 1, at + (down ? 1 : -1)))];

  return next ? id(next) : current;
}
