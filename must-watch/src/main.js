import './assets/main.scss'

import { createApp } from 'vue'
import indicador from './diretivas/indicador'
import surgir from './diretivas/surgir'
import preCarregar from './diretivas/preCarregar'
import { createPinia } from 'pinia'
import { registerSW } from 'virtual:pwa-register'

import App from './App.vue'
import router from './router'
import { useHistoricoStore } from './stores/historico'
import { useListasStore } from './stores/listas'
import { useConfigStore } from './stores/config'
import { useContaStore } from './stores/conta'
// Importado cedo: o aviso de "pode instalar" do navegador pode chegar antes da tela montar
import './stores/instalacao'
import { inicializarAutenticacao } from './services/firebase'
import { identificarUsuario, iniciarSentry, rastrearErro } from './services/sentry'
import { limparCachesGrandes } from './utils/armazenamento'

// antes de tudo: sem espaço no localStorage, até o login do Firebase deixa de ser salvo
limparCachesGrandes()

// iPhone: sem um ouvinte de toque, o :active (efeito de pressionar) não dispara
document.addEventListener('touchstart', () => {}, { passive: true })

// O PWA precisa verificar explicitamente por novas versões.
// Sem isso, um Service Worker antigo pode continuar entregando o build
// anterior no celular mesmo depois de um novo deploy.
registerSW({
  immediate: true,
  onRegisteredSW(swUrl, registration) {
    if (!registration) return

    const verificarAtualizacao = async () => {
      if (registration.installing || !navigator.onLine) return

      try {
        const resposta = await fetch(swUrl, {
          cache: 'no-store',
          headers: {
            'cache-control': 'no-cache',
          },
        })

        if (resposta.status === 200) {
          await registration.update()
        }
      } catch {
        // Sem rede, o app continua usando o cache offline normalmente.
      }
    }

    // Faz uma checagem rápida após abrir o app.
    window.setTimeout(verificarAtualizacao, 1000)

    // Ao voltar para o app no celular, verifica imediatamente se existe um deploy novo.
    const aoVoltar = () => {
      if (document.visibilityState === 'visible') verificarAtualizacao()
    }

    window.addEventListener('focus', verificarAtualizacao)
    document.addEventListener('visibilitychange', aoVoltar)

    // Mantém uma checagem periódica para sessões longas.
    window.setInterval(verificarAtualizacao, 15 * 60 * 1000)
  },
})

const app = createApp(App)
const pinia = createPinia()

app.use(pinia)
app.use(router)
app.directive('indicador', indicador) // fundo deslizante da aba ativa (v-indicador)
app.directive('surgir', surgir) // imagem aparece com fade ao carregar (v-surgir)
app.directive('pre-carregar', preCarregar) // detalhes do título buscados no toque/hover (v-pre-carregar)

// O localStorage já está disponível de imediato. A sincronização remota fica
// para depois da primeira renderização, evitando que Auth/Firestore concorram
// com os recursos críticos da tela inicial.
const historico = useHistoricoStore(pinia)
const listas = useListasStore(pinia)
const config = useConfigStore(pinia)
const conta = useContaStore(pinia)
app.mount('#app')

// coleta de erros: sobe sozinha quando o navegador estiver ocioso (ver services/sentry.js)
iniciarSentry(app, router)

/*
 * Ao abrir: só restaura a sessão que já existe (Google ou visitante de uma visita
 * anterior). Sem sessão, nada é lido do Firestore — quem só veio olhar fica no
 * localStorage, sem virar conta. O visitante anônimo nasce na primeira ação que
 * precisa guardar algo (ver services/firebase/base.js).
 */
const iniciarFirebase = async () => {
  try {
    await inicializarAutenticacao()
    await conta.atualizar()
    // agrupa os erros por conta no Sentry. Só o uid: nada de e-mail ou nome.
    identificarUsuario(conta.usuario?.uid || null)
    await Promise.all([
      historico.inicializarFirebase(),
      listas.inicializarFirebase(),
      config.inicializarFirebase(),
    ])
  } catch (erro) {
    console.error('[Must Watch] Falha ao inicializar autenticação:', erro)
    // erro tratado não vira evento sozinho: sem isto, o app abre sem sincronizar e ninguém fica sabendo
    rastrearErro(erro, { onde: 'inicializacao' })
  }
}

void iniciarFirebase()
