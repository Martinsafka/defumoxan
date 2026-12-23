import { useEffect, useState } from 'react'

const MINUTE_MS = 60_000

/**
 * The current time for rendering, refreshed on every full minute and whenever the app
 * comes back to the foreground. Tablet times are whole minutes, so a minute tick flips
 * the view exactly when a tablet comes due.
 */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const refresh = (): void => setNow(Date.now())
    const arm = (): void => {
      const untilNextMinute = MINUTE_MS - (Date.now() % MINUTE_MS)
      timer = setTimeout(() => {
        refresh()
        arm()
      }, untilNextMinute + 30)
    }

    arm()
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('focus', refresh)
    window.addEventListener('pageshow', refresh)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('focus', refresh)
      window.removeEventListener('pageshow', refresh)
    }
  }, [])

  return now
}
