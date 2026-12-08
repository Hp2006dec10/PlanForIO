export function localDateKey(date: Date) {
  return `${String(date.getFullYear()).padStart(4, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function combineDateTime(day: string, hour: string, minute: string, period: 'AM' | 'PM') {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !/^\d{1,2}$/.test(hour) || !/^\d{1,2}$/.test(minute)) return null;
  const h = Number(hour), m = Number(minute);
  if (h < 1 || h > 12 || m > 59) return null;
  const date = new Date(`${day}T${String(h % 12 + (period === 'PM' ? 12 : 0)).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`);
  // Reject invalid dates and local times skipped by daylight saving changes.
  if (!Number.isFinite(date.getTime()) || localDateKey(date) !== day || date.getHours() !== h % 12 + (period === 'PM' ? 12 : 0) || date.getMinutes() !== m) return null;
  return date.toISOString();
}
