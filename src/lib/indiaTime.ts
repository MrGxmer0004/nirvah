// Every time in the app is shown and picked in India time, whatever the phone or the server is set to.

const OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** The Indian date and clock time, as "2027-01-03T18:00". Also what a datetime-local field holds. */
export function toIndia(time: number | string): string {
  return new Date(new Date(time).getTime() + OFFSET_MS).toISOString().slice(0, 16);
}

/** The other way round. Null for a field that is still empty. */
export function fromIndia(local: string): string | null {
  const time = new Date(`${local}:00+05:30`);
  return Number.isNaN(time.getTime()) ? null : time.toISOString();
}

export const indiaDay = (time: number) => toIndia(time).slice(0, 10);

/** "Sunday 3 January, 6 PM". Written by hand, so the server and every browser give the same words. "6 PM" never splits over two lines. */
export function dayAndTime(iso: string): string {
  const local = new Date(new Date(iso).getTime() + OFFSET_MS);
  const [hour, minute] = [local.getUTCHours(), local.getUTCMinutes()];
  const clock = `${hour % 12 || 12}${minute ? `:${String(minute).padStart(2, "0")}` : ""}\u00a0${hour < 12 ? "AM" : "PM"}`;
  return `${DAYS[local.getUTCDay()]} ${local.getUTCDate()} ${MONTHS[local.getUTCMonth()]}, ${clock}`;
}

/** "Sun 3 Jan, 6 PM", for a button. */
export const shortDayAndTime = (iso: string) => dayAndTime(iso).replace(/^(\w{3})\w* (\d+) (\w{3})\w*/, "$1 $2 $3");

/** "By Sunday" means by 8 PM that day, or by its last minute when 8 PM has passed. */
export function endOfDay(day: string, now: number): string | null {
  const evening = fromIndia(`${day}T20:00`);
  return evening && new Date(evening).getTime() <= now ? fromIndia(`${day}T23:59`) : evening;
}

export const inDays = (days: number, now: number) => indiaDay(now + days * DAY_MS);

/** The coming Sunday, or today if it is Sunday. */
export function endOfWeek(now: number): string {
  return inDays((7 - new Date(now + OFFSET_MS).getUTCDay()) % 7, now);
}
