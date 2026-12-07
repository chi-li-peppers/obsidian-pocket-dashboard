export interface DebouncedFn<TArgs extends unknown[]> {
  (...args: TArgs): void;
  cancel(): void;
  flush(): void;
}

export function createDebounce<TArgs extends unknown[]>(
  fn: (...args: TArgs) => void,
  waitMs: number,
): DebouncedFn<TArgs> {
  let timer: number | null = null;
  let pendingArgs: TArgs | null = null;

  const debounced = (...args: TArgs): void => {
    pendingArgs = args;
    if (timer !== null) {
      window.clearTimeout(timer);
    }
    timer = window.setTimeout(() => {
      timer = null;
      const argsToRun = pendingArgs;
      pendingArgs = null;
      if (argsToRun) {
        fn(...argsToRun);
      }
    }, waitMs);
  };

  debounced.cancel = (): void => {
    if (timer !== null) {
      window.clearTimeout(timer);
      timer = null;
    }
    pendingArgs = null;
  };

  debounced.flush = (): void => {
    if (timer !== null) {
      window.clearTimeout(timer);
      timer = null;
    }
    const argsToRun = pendingArgs;
    pendingArgs = null;
    if (argsToRun) {
      fn(...argsToRun);
    }
  };

  return debounced;
}
