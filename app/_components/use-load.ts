import { useCallback, useEffect, useState } from 'react'
import type { Fail } from './shell'

// Loads data for a screen and runs changes, reloading after each one.
export function useLoad<Data>(loader: () => Promise<Data>, fail: Fail) {
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState('')
  const [isBusy, setBusy] = useState(false)

  const reload = useCallback(async () => {
    try {
      setData(await loader())
    } catch (failure) {
      setError(fail(failure))
    }
  }, [loader])

  useEffect(() => {
    setData(null)
    setError('')
    void reload()
  }, [reload])

  async function run(change: () => Promise<unknown>) {
    setBusy(true)
    setError('')
    try {
      await change()
      await reload()
      return true
    } catch (failure) {
      setError(fail(failure))
      return false
    } finally {
      setBusy(false)
    }
  }

  return { data, error, isBusy, run }
}
