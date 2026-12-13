export function containsMarkup(value: string): boolean {
  return /<\/?[a-z][^>]*>|<![a-z-][^>]*>/i.test(value);
}
