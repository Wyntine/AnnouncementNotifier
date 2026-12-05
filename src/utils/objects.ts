// TODO: Unused utility - remove or use
export function extractConditionally<
  T extends Record<string, unknown>,
  K extends keyof T,
>(obj: T, key: K): Partial<Record<K, NonNullable<T[K]>>> {
  if (!(key in obj) || !obj[key]) {
    return {};
  }
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- computed-key literal can't be typed without an assertion
  return { [key]: obj[key] } as Partial<Record<K, NonNullable<T[K]>>>;
}
