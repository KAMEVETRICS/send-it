import { describe, it, expect } from 'vitest';
import { parseQor, formatQor } from '../packages/core/src/amount';
describe('exact QOR amounts', () => {
  it('preserves the smallest unit and decimal quantities', () => {
    expect(parseQor('0.000001')).toBe(1n);
    expect(parseQor('1.25')).toBe(1250000n);
    expect(parseQor('10')).toBe(10000000n);
    expect(formatQor('1000001')).toBe('1.000001');
  });
  it.each(['0', '10.000001', '1e2', '1,5', '-1', '.5', '1.', '01', ' 1', '1.0000001', 'Infinity'])('rejects %s', value => expect(() => parseQor(value)).toThrow());
});
