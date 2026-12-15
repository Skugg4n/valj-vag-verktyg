// The visit centre without a network: the page itself is kept by
// public/besok-sw.js, and this remembers that Ola has logged in here.

const UID_KEY = 'vv-besok-uid'

/** Keep a copy of the visit centre on this computer. True when it is in place. */
export async function keepOffline() {
  const sw = globalThis.navigator?.serviceWorker
  if (!sw) return false
  try {
    await sw.register('/besok-sw.js', { scope: '/besok', updateViaCache: 'none' })
    const reg = await sw.ready
    return !!reg.active
  } catch {
    return false
  }
}

export function rememberUid(uid, storage = globalThis.localStorage) {
  try { storage.setItem(UID_KEY, uid) } catch { /* private mode: login is needed each time */ }
}

export function forgetUid(storage = globalThis.localStorage) {
  try { storage.removeItem(UID_KEY) } catch { /* nothing to forget */ }
}

export function rememberedUid(storage = globalThis.localStorage) {
  try { return storage.getItem(UID_KEY) || '' } catch { return '' }
}
