export interface RecapMonth {
  from: Date;
  to: Date;
}

export function recapMonth(today: Date, monthsAgo: number): RecapMonth {
  const year = today.getFullYear();
  const month = today.getMonth() - monthsAgo;
  return { from: new Date(year, month, 1), to: new Date(year, month + 1, 1) };
}

export function hasOlderMonth(month: RecapMonth, firstSessionAt: number | null): boolean {
  return firstSessionAt !== null && firstSessionAt < month.from.getTime();
}
