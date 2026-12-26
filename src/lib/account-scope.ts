export function createScope() {
  let current = 0;
  const listeners = new Set<() => void>();
  const guard = () => {
    const started = current;
    return () => started === current;
  };
  return {
    guard,
    current: () => current,
    begin: () => {
      current++;
      listeners.forEach((listener) => listener());
      return guard();
    },
    onChange: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

export const accountScope = createScope();
