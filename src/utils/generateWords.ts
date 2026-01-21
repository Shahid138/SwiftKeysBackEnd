export function generateWords(
  corpus: string[],
  count: number
): string[] {
  if (count <= 0) {
    throw new Error("Invalid word count")
  }

  if (count > corpus.length) {
    throw new Error("Word count exceeds corpus size")
  }

  const shuffled = [...corpus]

  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]
  }

  return shuffled.slice(0, count)
}
