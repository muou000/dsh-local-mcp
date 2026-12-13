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
