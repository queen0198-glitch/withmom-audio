// D1 의 datetime('now') 와 같은 형식(UTC, 'YYYY-MM-DD HH:MM:SS')
export function sqlTime(msFromNow = 0) {
  return new Date(Date.now() + msFromNow).toISOString().replace('T', ' ').slice(0, 19);
}
export const MIN = 60 * 1000;
export const HOUR = 60 * MIN;
export const DAY = 24 * HOUR;
