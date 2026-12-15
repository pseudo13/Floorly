import { Signal, signal, computed, effect } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';

/**
 * @ngx-translate v20 style translate() Signal.
 * Reads keyFn and paramsFn inside a Signal so changes trigger re-render automatically.
 */
export function translateSignal(
  trans: TranslateService,
  keyFn: () => string,
  paramsFn?: () => Record<string, unknown>,
): Signal<string> {
  const inner = signal('');

  effect(() => {
    const key = keyFn(); // tracked by effect
    const params = paramsFn?.() ?? {};
    inner.set(trans.instant(key, params));
  });

  // Read params to make it reactive
  return computed(() => {
    if (paramsFn) paramsFn(); // trigger dependency
    return inner();
  });
}
