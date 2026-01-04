// PWA Registration
import { registerSW } from 'virtual:pwa-register'

const updateSW = registerSW({
  onNeedRefresh() {
    // Show a prompt to the user to refresh the page
    if (confirm('Eine neue Version ist verfügbar. Seite neu laden?')) {
      updateSW(true)
    }
  },
  onOfflineReady() {
    console.log('App ist jetzt offline verfügbar')
  },
  onRegistered(r) {
    console.log('Service Worker registriert:', r)
  },
  onRegisterError(error) {
    console.error('Service Worker Registrierung fehlgeschlagen:', error)
  },
})

export { updateSW }
