export const PUB_MACHINE_CONTROLS = {
  start: 'Start',
  hold: 'Hold',
  held: 'Held',
  nudge: 'Nudge',
  ready: 'Kitchen open',
  running: 'Choosing dinner…',
} as const;

export function reelNeighbours<T extends { id: string }>(pool: T[], currentId?: string | null): {
  previous: T | null;
  current: T | null;
  next: T | null;
} {
  if (pool.length === 0) return { previous: null, current: null, next: null };
  const found = currentId ? pool.findIndex((item) => item.id === currentId) : -1;
  const index = found >= 0 ? found : 0;
  if (pool.length === 1) return { previous: null, current: pool[index], next: null };
  return {
    previous: pool[(index - 1 + pool.length) % pool.length],
    current: pool[index],
    next: pool[(index + 1) % pool.length],
  };
}
