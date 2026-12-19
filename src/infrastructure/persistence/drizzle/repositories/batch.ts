export const INSERT_BATCH_SIZE = 200;

export function chunkArray<T>(
  items: readonly T[],
  batchSize: number = INSERT_BATCH_SIZE,
): T[][] {
  if (items.length === 0) {
    return [];
  }

  const size = Math.max(1, Math.floor(batchSize));
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}
