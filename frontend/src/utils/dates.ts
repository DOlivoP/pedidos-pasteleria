export const DAY_NAMES = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
export const DAY_SHORT = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']
export const DAY_INITIALS = ['D', 'L', 'M', 'M', 'J', 'V', 'S']
/** Las iniciales en el orden de los calendarios, que empiezan en lunes. */
export const WEEK_INITIALS = ['L', 'M', 'M', 'J', 'V', 'S', 'D']
export const MONTHS = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
]
const MONTHS_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

export function capitalize(text: string): string {
  return text.charAt(0).toLocaleUpperCase('es-MX') + text.slice(1)
}

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, date.getHours(), date.getMinutes())
}

/** Cuántos días van desde el lunes: 0 el lunes, 6 el domingo. getDay() en cambio da 0 el domingo. */
export function daysSinceMonday(date: Date): number {
  return (date.getDay() + 6) % 7
}

/** El lunes de la semana de date, a la misma hora. */
export function startOfWeek(date: Date): Date {
  return addDays(date, -daysSinceMonday(date))
}

export function isSameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}

/** "1:30" y "p. m." por separado, para las filas de la lista. */
export function formatTimeParts(date: Date): { time: string; period: string } {
  const hours = date.getHours()
  const minutes = String(date.getMinutes()).padStart(2, '0')
  return {
    time: `${hours % 12 || 12}:${minutes}`,
    period: hours < 12 ? 'a. m.' : 'p. m.',
  }
}

/** "1:30 p. m." */
export function formatTime(date: Date): string {
  const { time, period } = formatTimeParts(date)
  return `${time} ${period}`
}

/** "viernes 2 de octubre" */
export function formatLongDate(date: Date): string {
  return `${DAY_NAMES[date.getDay()]} ${date.getDate()} de ${MONTHS[date.getMonth()]}`
}

/** "Sáb 3" */
export function formatShortDay(date: Date): string {
  return `${DAY_SHORT[date.getDay()]} ${date.getDate()}`
}

/** "26 sep" */
export function formatShortDate(date: Date): string {
  return `${date.getDate()} ${MONTHS_SHORT[date.getMonth()]}`
}

/** "28 de septiembre" */
export function formatDayMonth(date: Date): string {
  return `${date.getDate()} de ${MONTHS[date.getMonth()]}`
}

/** "Hoy", "Mañana" o "el viernes 9 de octubre". */
export function relativeDay(date: Date, today: Date): string {
  const diff = Math.round((startOfDay(date).getTime() - startOfDay(today).getTime()) / 86_400_000)
  if (diff === 0) return 'hoy'
  if (diff === 1) return 'mañana'
  if (diff === -1) return 'ayer'
  return `el ${formatLongDate(date)}`
}

/** "2026-10-03": sirve para la dirección de la página y para los <input type="date">. */
export function dateKey(date: Date): string {
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${m}-${d}`
}

export function parseDateKey(key: string): Date | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key)
  if (!match) return undefined
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  return Number.isNaN(date.getTime()) ? undefined : date
}

/** "13:30", para los <input type="time">. */
export function timeKey(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

export function combineDateTime(day: string, time: string): Date | undefined {
  const date = parseDateKey(day)
  const match = /^(\d{2}):(\d{2})$/.exec(time)
  if (!date || !match) return undefined
  date.setHours(Number(match[1]), Number(match[2]))
  return date
}

/** "hace un momento", "hace 5 min", "hace 3 h", "ayer", "el 2 de octubre". */
export function timeAgo(date: Date, now: Date): string {
  const minutes = Math.floor((now.getTime() - date.getTime()) / 60_000)
  if (minutes < 1) return 'hace un momento'
  if (minutes < 60) return `hace ${minutes} min`
  if (isSameDay(date, now)) return `hace ${Math.floor(minutes / 60)} h`
  if (isSameDay(date, addDays(now, -1))) return 'ayer'
  return `el ${formatDayMonth(date)}`
}

/** "Hoy, 1:30 p. m.", "Mañana, 9:00 a. m." o "Vie 6, 7:00 p. m." */
export function whenLabel(date: Date, now: Date): string {
  const day = relativeDay(date, now)
  return `${day.startsWith('el ') ? formatShortDay(date) : capitalize(day)}, ${formatTime(date)}`
}
