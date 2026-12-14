const scopes = new WeakMap()

export function setProjectConnectionStatus(scope, serverName, status) {
  let entries = scopes.get(scope)
  if (!entries) scopes.set(scope, entries = new Map())
  entries.set(serverName, status)
  return () => {
    if (entries.get(serverName) === status) entries.delete(serverName)
    if (entries.size === 0) scopes.delete(scope)
  }
}

export function getProjectConnectionStatus(scope, serverName) {
  return scopes.get(scope)?.get(serverName)
}

/** Wake active management views without retaining Agents or exposing server data.
 * Callers compare their workspace snapshot before waiting and after every wake. */
export function createStatusUpdates() {
  const waiters = new Set()
  return {
    changed() {
      for (const wake of waiters) wake()
    },
    wait(signal, timeoutMs) {
      signal?.throwIfAborted()
      return new Promise(resolve => {
        function wake() {
          clearTimeout(timer)
          waiters.delete(wake)
          signal?.removeEventListener('abort', wake)
          resolve()
        }
        const timer = setTimeout(wake, timeoutMs)
        waiters.add(wake)
        signal?.addEventListener('abort', wake, { once: true })
      })
    },
  }
}
