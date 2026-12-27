/** Business dates have no time or zone: Prisma reads them as midnight UTC. */
export function toDay(date: Date): string;
export function toDay(date: Date | null): string | null;
export function toDay(date: Date | null): string | null {
  return date && date.toISOString().slice(0, 10);
}
