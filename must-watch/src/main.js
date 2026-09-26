import './assets/main.css'

import { createApp } from 'vue'
import { createPinia } from 'pinia'

import App from './App.vue'
import router from './router'
import { useHistoricoStore } from './stores/historico'

const app = createApp(App)
const pinia = createPinia()

app.use(pinia)
app.use(router)

// O localStorage já está disponível de imediato. A sincronização remota fica
// para depois da primeira renderização, evitando que Auth/Firestore concorram
// com os recursos críticos da tela inicial.
const historico = useHistoricoStore(pinia)
app.mount('#app')

const iniciarFirebase = () => {
  void historico.inicializarFirebase()
}

if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
  window.requestIdleCallback(iniciarFirebase, { timeout: 1500 })
} else {
  window.setTimeout(iniciarFirebase, 0)
}
