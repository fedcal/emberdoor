type Listener = (total: number) => void;
const listeners = new Set<Listener>();
export function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
export function setTotal(total: number): void {
  for (const listener of listeners) listener(total);
}
const marks: Element[] = [];
export function mark(el: Element): void { marks.push(el); }
export function clear(): void { marks.forEach((el) => el.remove()); }
