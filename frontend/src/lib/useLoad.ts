import { useEffect, useState } from 'react'
import { ApiError, messageOf } from './api'

type State<T> = { status: 'loading' } | { status: 'ready'; data: T } | { status: 'failed'; message: string; missing: boolean }

// Loads once per key. "load" can change between renders without loading again.
export function useLoad<T>(key: string, load: () => Promise<T>): State<T> {
  const [state, setState] = useState<{ key: string; value: State<T> }>({ key, value: { status: 'loading' } })
  useEffect(() => {
    let current = true
    load()
      .then((data) => current && setState({ key, value: { status: 'ready', data } }))
      .catch((err) => current && setState({ key, value: { status: 'failed', message: messageOf(err), missing: err instanceof ApiError && err.status === 404 } }))
    return () => {
      current = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return state.key === key ? state.value : { status: 'loading' }
}

// SQLite writes "2026-12-24 10:00:00" in UTC, without saying so.
export const readDate = (text: string) => new Date(/[TZ]/.test(text) ? text : `${text.replace(' ', 'T')}Z`)
export const longDate = (text: string) => readDate(text).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
