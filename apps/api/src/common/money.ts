/** The database limits amounts to 10^13, which a number holds exactly. */
export function toMinor(amount: bigint): number;
export function toMinor(amount: bigint | null): number | null;
export function toMinor(amount: bigint | null): number | null {
  return amount === null ? null : Number(amount);
}
