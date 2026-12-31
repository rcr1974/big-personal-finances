export function trimCharFromEnds(value: string, char: string): string {
  if (char.length !== 1 || value.length === 0) {
    return value;
  }
  let start = 0;
  let end = value.length;
  while (start < end && value[start] === char) {
    start += 1;
  }
  while (end > start && value[end - 1] === char) {
    end -= 1;
  }
  return value.slice(start, end);
}

export function trimTrailingChar(value: string, char: string): string {
  if (char.length !== 1 || value.length === 0) {
    return value;
  }
  let end = value.length;
  while (end > 0 && value[end - 1] === char) {
    end -= 1;
  }
  return value.slice(0, end);
}

export function trimTrailingDecimalZeros(fixed: string): string {
  if (!fixed.includes(".")) {
    return fixed;
  }
  const withoutZeros = trimTrailingChar(fixed, "0");
  return withoutZeros.endsWith(".") ? withoutZeros.slice(0, -1) : withoutZeros;
}
