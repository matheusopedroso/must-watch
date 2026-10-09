<script setup>
/*
 * Ajustes → Avisos → "Avisos no celular": liga o aviso de episódio novo com o app fechado
 * (Firebase Cloud Messaging). A permissão é por APARELHO, então o botão fala deste aparelho e
 * os outros continuam como estão.
 * A lista do que você acompanha vai para `avisosPush/{uid}` e é o que a rotina diária lê
 * (functions/notificacoes.js); ligar aqui é o que cria esse documento.
 */
import { computed, onMounted, ref } from 'vue'
import CartaoAjuste from './CartaoAjuste.vue'
import {
  desligarAvisosPush,
  ligarAvisosPush,
  motivoIndisponivel,
  permissaoAvisos,
  testarAvisoLocal,
  tokenDesteAparelho,
} from '@/services/firebase'
import { useAvisosPush } from '@/composables/useAvisosPush'
import { useInstalacaoStore } from '@/stores/instalacao'
import { useUiStore } from '@/stores/ui'

const ui = useUiStore()
const instalacao = useInstalacaoStore()
const { sincronizar } = useAvisosPush()

// null = dá para ligar; qualquer outra coisa é o motivo exato (ver motivoIndisponivel)
const impedimento = motivoIndisponivel()
const suportado = impedimento === null
const ligado = ref(Boolean(tokenDesteAparelho()))
const ocupado = ref(false)
const permissao = ref(permissaoAvisos())
onMounted(() => { permissao.value = permissaoAvisos() })

// iPhone: push no PWA só funciona com o app instalado na tela inicial (iOS 16.4+)
const ehIphone = computed(() => /iPhone|iPad|iPod/i.test(navigator.userAgent || ''))
const precisaInstalar = computed(() => ehIphone.value && !instalacao.instalado)

const bloqueado = computed(() => permissao.value === 'denied')
const selo = computed(() => {
  if (!suportado) return 'Indisponível'
  if (bloqueado.value) return 'Bloqueado'
  return ligado.value ? 'Ligado' : 'Desligado'
})

/* cada motivo com o seu conserto, para não precisar adivinhar */
const IMPEDIMENTOS = {
  'sem-chave': 'Falta a chave VAPID neste build: ponha VITE_FIREBASE_VAPID_KEY no .env.local e publique de novo (ela entra na hora do build, não adianta só salvar o arquivo).',
  'sem-firebase': 'As chaves do Firebase não entraram neste build (VITE_FIREBASE_* no .env.local).',
  'sem-https': 'Avisos só funcionam em https (ou em localhost).',
  'sem-notificacao': 'Este navegador não tem notificações. No Android, use o Chrome.',
  'sem-service-worker': 'Este navegador não tem service worker — costuma ser aba anônima ou dados do site bloqueados.',
  'sem-push': 'Este navegador não tem Push API. No iPhone, só funciona com o app instalado na tela inicial (iOS 16.4+).',
  'sem-janela': 'Avisos só funcionam no navegador.',
}

const recado = computed(() => {
  if (!suportado) return IMPEDIMENTOS[impedimento] || 'Este navegador não envia avisos.'
  if (precisaInstalar.value) return 'No iPhone, instale o app na tela inicial primeiro (aba App, aqui nos Ajustes). Só assim o iOS entrega os avisos.'
  if (bloqueado.value) return 'Você bloqueou os avisos deste site. Libere nas permissões do navegador e volte aqui.'
  if (ligado.value) return 'Este aparelho recebe os avisos. Desligar aqui não mexe nos seus outros aparelhos.'
  return 'Receba no celular quando sair episódio das séries que você acompanha, mesmo com o app fechado.'
})

const MOTIVOS = {
  negada: 'Você recusou a permissão. Para ligar, libere os avisos nas permissões do navegador.',
  'sem-suporte': 'Este navegador não envia avisos.',
  'sem-token': 'O navegador não liberou o aviso agora. Tente de novo em instantes.',
  erro: 'Não deu para ligar os avisos agora. Tente de novo mais tarde.',
}

async function alternar() {
  if (ocupado.value) return
  ocupado.value = true
  try {
    if (ligado.value) {
      await desligarAvisosPush()
      ligado.value = false
      await sincronizar({ ativo: false })
      ui.avisar('Avisos desligados neste aparelho')
      return
    }
    const { ok, motivo } = await ligarAvisosPush()
    permissao.value = permissaoAvisos()
    if (!ok) { ui.avisar(MOTIVOS[motivo] || MOTIVOS.erro, { icone: 'aviso' }); return }
    ligado.value = true
    await sincronizar()
    ui.avisar('Pronto: este aparelho vai avisar sobre episódio novo ✓')
  } finally {
    ocupado.value = false
  }
}

/* teste local: mostra um aviso sem passar pelo Firebase (ver testarAvisoLocal) */
async function testar() {
  if (ocupado.value) return
  ocupado.value = true
  try {
    const { ok, motivo } = await testarAvisoLocal()
    if (ok) ui.avisar('Aviso de teste enviado — olhe a barra de notificações')
    else if (motivo === 'sem-permissao') ui.avisar('Ligue os avisos neste aparelho primeiro.', { icone: 'aviso' })
    else ui.avisar('Não deu para mostrar o aviso de teste.', { icone: 'aviso' })
  } finally {
    ocupado.value = false
  }
}
</script>

<template>
  <CartaoAjuste
    titulo="Avisos no celular"
    :selo="selo"
    :ligado="ligado"
    :descricao="recado"
  >
    <template #icone>
      <svg viewBox="0 0 24 24"><rect x="7" y="2" width="10" height="20" rx="2" /><path d="M11 18h2" /></svg>
    </template>
    <template #acao>
      <button
        type="button"
        class="btn contorno smaller"
        :disabled="!suportado || bloqueado || precisaInstalar || ocupado"
        @click="alternar"
      >
        {{ ocupado ? 'Um instante…' : ligado ? 'Desligar' : 'Ativar neste aparelho' }}
      </button>
    </template>
    <!-- só com os avisos ligados: prova que o aparelho mostra, sem depender do Firebase -->
    <div v-if="ligado" class="aj-info">
      <span>Não está chegando aviso? Faça um teste que não passa pelo servidor.</span>
      <button type="button" class="btn contorno smaller" :disabled="ocupado" @click="testar">Testar aqui</button>
    </div>
  </CartaoAjuste>
</template>
