// Calendar dates are plain 'YYYY-MM-DD' strings in Indian time.
const pad = n => String(n).padStart(2, '0');
export const isoDate = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
export const daysInMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
export const todayIST = (now = new Date()) => new Date(now.getTime() + 19800000).toISOString().slice(0, 10);
export function monthBefore(date) {
    const [y, m, d] = date.split('-').map(Number), py = m === 1 ? y - 1 : y, pm = m === 1 ? 12 : m - 1;
    return isoDate(py, pm, Math.min(d, daysInMonth(py, pm)));
}
export const lastMonthRange = () => { const to = todayIST(); return { from: monthBefore(to), to }; };
export const startIST = date => new Date(date + 'T00:00:00+05:30').toISOString();
export const endIST = date => new Date(new Date(date + 'T00:00:00+05:30').getTime() + 86400000).toISOString();
