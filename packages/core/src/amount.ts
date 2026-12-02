export function parseQor(input: string): bigint {
  if (!/^(0|[1-9]\d*)(\.\d{1,6})?$/.test(input) || input.length > 12) throw new Error('INVALID_AMOUNT');
  const [whole, fraction = ''] = input.split('.');
  const amount = BigInt(whole) * 1000000n + BigInt(fraction.padEnd(6, '0'));
  if (amount < 1n || amount > 10000000n) throw new Error('AMOUNT_OUT_OF_RANGE');
  return amount;
}
export function formatQor(input: string): string {
  const amount = BigInt(input);
  const fraction = (amount % 1000000n).toString().padStart(6, '0').replace(/0+$/, '');
  return `${amount / 1000000n}${fraction ? '.' + fraction : ''}`;
}
