type InstallEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let deferred: InstallEvent | null = null
const listeners = new Set<() => void>()

function notify() {
  for (const listener of listeners) listener()
}

export function isStandalone() {
  if (typeof window === 'undefined') return false
  const media = window.matchMedia('(display-mode: standalone)').matches
  const ios = 'standalone' in navigator && Boolean((navigator as Navigator & { standalone?: boolean }).standalone)
  return media || ios
}

export function isIos() {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent
  return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

export function isIpad() {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent
  return /iPad/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

export function canPromptInstall() {
  return Boolean(deferred)
}

export function listenInstallReady(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function watchInstallPrompt() {
  if (typeof window === 'undefined') return () => {}
  const onPrompt = (event: Event) => {
    event.preventDefault()
    deferred = event as InstallEvent
    notify()
  }
  window.addEventListener('beforeinstallprompt', onPrompt)
  window.addEventListener('appinstalled', () => {
    deferred = null
    notify()
  })
  return () => window.removeEventListener('beforeinstallprompt', onPrompt)
}

export async function promptInstall() {
  if (!deferred) return false
  const event = deferred
  deferred = null
  notify()
  await event.prompt()
  const choice = await event.userChoice
  return choice.outcome === 'accepted'
}

const DISMISS_KEY = 'julius-install-dismissed'

export function installDismissed() {
  if (typeof localStorage === 'undefined') return false
  return localStorage.getItem(DISMISS_KEY) === '1'
}

export function dismissInstall() {
  if (typeof localStorage === 'undefined') return
  localStorage.setItem(DISMISS_KEY, '1')
}
