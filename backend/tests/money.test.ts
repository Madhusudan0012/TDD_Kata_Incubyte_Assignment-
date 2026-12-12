import { calculateTotalPrice } from '../src/utils/money';

describe('calculateTotalPrice', () => {
  it.each([
    [499, 2, 998],
    [19.99, 3, 59.97],
    [33.33, 3, 99.99],
    [0.1, 3, 0.3],
    [250.5, 4, 1002],
    [0, 5, 0],
  ])('price %p x %p tickets = %p', (price, tickets, expected) => {
    expect(calculateTotalPrice(price, tickets)).toBe(expected);
  });
});