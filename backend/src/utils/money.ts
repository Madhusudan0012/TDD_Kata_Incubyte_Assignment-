/**
 * Total price of a booking, rounded to 2 decimals.
 * Works in the smallest currency unit (paise/cents) so floating point drift
 * cannot appear: 19.99 x 3 is 59.97, not 59.97000000000001.
 */
export function calculateTotalPrice(pricePerTicket: number, tickets: number): number {
  return (Math.round(pricePerTicket * 100) * tickets) / 100;
}