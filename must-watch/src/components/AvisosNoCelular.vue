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
  permissaoAvisos,
  suportaAvisosPush,
  tokenDesteAparelho,
} from '@/services/firebase'
import { useAvisosPush } from '@/composables/useAvisosPush'
import { useInstalacaoStore } from '@/stores/instalacao'
import { useUiStore } from '@/stores/ui'

const ui = useUiStore()
const instalacao = useInstalacaoStore()
const { sincronizar } = useAvisosPush()

const suportado = suportaAvisosPush()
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

const recado = computed(() => {
  if (!suportado) return 'Este navegador não envia avisos. Tente pelo Chrome no Android ou pelo app instalado no iPhone.'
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
  </CartaoAjuste>
</template>
