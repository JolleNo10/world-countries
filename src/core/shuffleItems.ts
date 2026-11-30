/** Shuffle a copy using the supplied randomness. */
export function shuffleItems<T>(values: readonly T[], random: () => number = Math.random): T[] {
  const result = [...values]
  for (let index = result.length - 1; index > 0; index -= 1) {
    const value = Math.max(0, Math.min(0.999999999, random()))
    const swapWith = Math.floor(value * (index + 1))
    ;[result[index], result[swapWith]] = [result[swapWith], result[index]]
  }
  return result
}
