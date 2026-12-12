/**
 * A tags model update with every locked id the update dropped put back where it
 * was. New ids go last. Guarding the model (rather than disabling the chip)
 * matters: reka-ui's TagsInput counts disabled chips out of its removal index
 * but not out of the model, so Backspace would remove the wrong tag.
 */
export function keepLockedTags(
  current: string[],
  next: string[],
  locked: string[] = [],
): string[] {
  if (!locked.length) return next;
  const kept = current.filter((id) => next.includes(id) || locked.includes(id));
  return [...kept, ...next.filter((id) => !current.includes(id))];
}
