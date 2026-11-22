/** CAS check digit: sum of digits (right to left, weights 1,2,3...) mod 10 equals the last digit. */
export function isValidCasChecksum(cas: string): boolean {
  if (!/^\d{2,7}-\d{2}-\d$/.test(cas)) return false;
  const d = cas.replace(/-/g, '');
  let sum = 0;
  d.slice(0, -1).split('').reverse().forEach((x, i) => (sum += Number(x) * (i + 1)));
  return sum % 10 === Number(d.slice(-1));
}
