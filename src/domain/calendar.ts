/** Journal dates are local calendar days. Noon avoids midnight clock transitions. */
export function calendarDate(key: string): Date {
  return new Date(key + "T12:00:00");
}

export function localDateKey(date: Date): string {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

export function boundedDate(key: string): string {
  return key < START ? START : key > END ? END : key;
}

export function formatDate(key: string, options: Intl.DateTimeFormatOptions): string {
  return calendarDate(key).toLocaleDateString("en-US", options);
}

export function shiftDate(key: string, count: number): string {
  const date = calendarDate(key);
  date.setDate(date.getDate() + count);
  return localDateKey(date);
}

export function weekRange(key: string): [string, string] {
  const monday = shiftDate(key, -((calendarDate(key).getDay() + 6) % 7));
  return [monday, shiftDate(monday, 6)];
}

export function shiftMonth(key: string, offset: number): string {
  const date = calendarDate(key);
  date.setDate(1);
  date.setMonth(date.getMonth() + offset + 1, 0);
  return boundedDate(localDateKey(date));
}

export const TODAY = localDateKey(new Date());
export const START = "1900-01-01";
export const END = TODAY;
