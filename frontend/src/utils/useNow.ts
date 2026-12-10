import { useEffect, useState } from 'react'

/** La hora actual, que se actualiza cada minuto (para saber qué pedidos ya van tarde). */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(id)
  }, [])
  return now
}
