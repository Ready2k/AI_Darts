import { useEffect, useState } from 'react'
import { API_URL } from '../config/api'

// GET from the main server. The last answer stays while the next one loads, so
// a screen doesn't blink when a filter changes; `loading` says it is on its way.
// Nothing is fetched while `path` is null.
export function useFetched(path) {
  const [state, setState] = useState({ path: null, data: null, failed: false })
  useEffect(() => {
    if (!path) return undefined
    let live = true
    fetch(`${API_URL}${path}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data) => live && setState({ path, data, failed: false }))
      .catch(() => live && setState({ path, data: null, failed: true }))
    return () => { live = false }
  }, [path])
  return { ...state, loading: state.path !== path }
}
