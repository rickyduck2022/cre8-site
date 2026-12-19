export function moveItem<T>(items: readonly T[], fromIndex: number, toIndex: number): T[] {
  if (fromIndex < 0 || fromIndex >= items.length) return [...items];
  const target = Math.max(0, Math.min(items.length - 1, toIndex));
  if (fromIndex === target) return [...items];
  const next = [...items];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(target, 0, moved);
  return next;
}

export function swapAdjacent<T>(items: readonly T[], index: number, direction: -1 | 1): T[] {
  const target = index + direction;
  if (index < 0 || index >= items.length || target < 0 || target >= items.length) return [...items];
  const next = [...items];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

export function reorderByDrop<T>(items: readonly T[], dragged: T, target: T, position: "before" | "after"): T[] {
  if (dragged === target) return [...items];
  const from = items.indexOf(dragged);
  const targetIndex = items.indexOf(target);
  if (from === -1 || targetIndex === -1) return [...items];
  const without = items.filter((item) => item !== dragged);
  const insertAt = without.indexOf(target) + (position === "after" ? 1 : 0);
  const next = [...without];
  next.splice(insertAt, 0, dragged);
  return next;
}
