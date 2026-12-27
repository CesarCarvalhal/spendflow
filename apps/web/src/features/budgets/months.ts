export interface MonthPoint {
  /** `2027-01` */
  month: string;
  consumedMinor: number;
}

const nextMonth = (month: string): string => {
  const [year = 0, number = 0] = month.split('-').map(Number);
  return number === 12 ? `${year + 1}-01` : `${year}-${String(number + 1).padStart(2, '0')}`;
};

/**
 * Every month of the period, also the empty ones. An expense linked to a purchase can belong to a
 * month outside, so the range grows to show it.
 */
export function fillMonths(
  { startsOn, endsOn }: { startsOn: string; endsOn: string },
  points: MonthPoint[],
): MonthPoint[] {
  const months = [startsOn.slice(0, 7), endsOn.slice(0, 7), ...points.map(({ month }) => month)];
  months.sort();
  const last = months.at(-1) ?? '';
  const filled: MonthPoint[] = [];
  for (let month = months[0] ?? ''; month && month <= last; month = nextMonth(month)) {
    const point = points.find((candidate) => candidate.month === month);
    filled.push({ month, consumedMinor: point?.consumedMinor ?? 0 });
  }
  return filled;
}
