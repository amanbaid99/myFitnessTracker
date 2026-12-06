/**
 * Pure helpers for the Reorder sheet (components/plan/reorder-sheet.tsx):
 * where a dragged row lands, and which sort orders need saving.
 */

/** The list with the item at `from` moved to `to`. */
export function moveIndex<T>(list: readonly T[], from: number, to: number): T[] {
  const next = list.slice();
  if (from < 0 || from >= list.length) return next;
  const [item] = next.splice(from, 1);
  next.splice(Math.max(0, Math.min(to, next.length)), 0, item);
  return next;
}

/**
 * Where a dragged row lands: the number of other rows whose middle is above
 * the dragged row's middle. `centers` are each row's vertical middle before
 * the drag started; `offset` is how far the dragged row has moved.
 */
export function dropIndex(centers: readonly number[], from: number, offset: number): number {
  const middle = centers[from] + offset;
  let index = 0;
  centers.forEach((center, i) => {
    if (i !== from && center < middle) index++;
  });
  return index;
}

/**
 * The sort order each row should have for `orderedIds`, keeping the day's
 * existing sort values (so nothing else shifts) and returning only rows that
 * change. Duplicate or missing values fall back to 1, 2, 3.
 */
export function sortOrderUpdates(
  items: readonly { id: string; sortOrder: number }[],
  orderedIds: readonly string[],
): { id: string; sortOrder: number }[] {
  const byId = new Map(items.map((i) => [i.id, i]));
  if (orderedIds.length !== items.length || orderedIds.some((id) => !byId.has(id)) || new Set(orderedIds).size !== orderedIds.length) {
    throw new Error("The new order must list each exercise once.");
  }
  const values = items.map((i) => i.sortOrder).sort((a, b) => a - b);
  const unique = new Set(values).size === values.length && values.every(Number.isFinite);
  const slots = unique ? values : items.map((_, i) => i + 1);
  return orderedIds
    .map((id, i) => ({ id, sortOrder: slots[i] }))
    .filter(({ id, sortOrder }) => byId.get(id)!.sortOrder !== sortOrder);
}

/**
 * A custom workout's slots in the order the Reorder sheet saved. Slots the
 * sheet did not list (none today) keep their place; listed ones fill the
 * places listed slots held, in the new order.
 */
export function reorderSlots<T extends { id: string }>(slots: readonly T[], orderedIds: readonly string[]): T[] {
  const listed = new Set(orderedIds);
  const byId = new Map(slots.map((s) => [s.id, s]));
  const queue = orderedIds.filter((id) => byId.has(id)).map((id) => byId.get(id)!);
  if (queue.length !== slots.filter((s) => listed.has(s.id)).length) throw new Error("The new order must list each exercise once.");
  return slots.map((s) => (listed.has(s.id) ? queue.shift()! : s));
}
