import { useEffect, useState } from 'react'

/** Loads data whenever `key` changes, and cancels the old request so a late reply
 *  can never overwrite a newer one. */
export function useLoad<T>(load: (signal: AbortSignal) => Promise<T>, key: string) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const ctl = new AbortController()
    setLoading(true)
    setError('')
    load(ctl.signal)
      .then((d) => { if (!ctl.signal.aborted) setData(d) })
      .catch((e: Error) => { if (!ctl.signal.aborted) setError(e.message) })
      .finally(() => { if (!ctl.signal.aborted) setLoading(false) })
    return () => ctl.abort()
    // `load` is a new function every render; `key` says when the request really changed.
  }, [key, attempt])

  return { data, error, loading, retry: () => setAttempt((a) => a + 1) }
}
