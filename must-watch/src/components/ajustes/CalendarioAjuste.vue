<script setup>
/*
 * Cartão "No seu calendário" em Configurações → Avisos: o link pessoal do calendário de estreias
 * (functions/calendario.js). Assinado uma vez no Google Agenda ou no Calendário do iPhone, cada
 * episódio e estreia do que a pessoa acompanha aparece no dia certo, e o calendário se atualiza sozinho.
 * Custo: 1 leitura (o link guardado) ao abrir a aba; gerar e trocar passam pela função calendarioLink.
 */
import { computed, onMounted, ref } from 'vue'
import CartaoAjuste from '@/components/CartaoAjuste.vue'
import IconeApp from '@/components/IconeApp.vue'
import { useAcompanhamentoStore } from '@/stores/acompanhamento'
import { useUiStore } from '@/stores/ui'
import { desligarCalendario, gerarLinkDoCalendario, lerLinkDoCalendario } from '@/repositorios/calendario'
import { linkGoogleAgenda, linkWebcal } from '@/utils/calendarioLink'
import { copiarTexto } from '@/utils/compartilharLink'

const ui = useUiStore()
const acompanhamento = useAcompanhamentoStore()
const totalAcompanhados = computed(() => acompanhamento.listaAcompanhando().length)

const url = ref(null)
const ocupado = ref(false)
const erro = ref('')

onMounted(async () => {
  try { url.value = await lerLinkDoCalendario() } catch { /* sem conexão: o botão de gerar continua */ }
})

async function executar(acao) {
  ocupado.value = true
  erro.value = ''
  try {
    await acao()
  } catch (e) {
    erro.value = e?.message || 'Não deu certo agora. Tente de novo.'
  } finally {
    ocupado.value = false
  }
}

const gerar = () => executar(async () => { url.value = await gerarLinkDoCalendario() })

async function trocar() {
  const ok = await ui.confirmar({
    grupo: 'Calendário',
    titulo: 'Trocar o link?',
    mensagem: 'O calendário assinado com o link atual para de receber novidades. Você vai precisar assinar o novo.',
    confirmar: 'Trocar',
  })
  if (ok) await gerar()
}

async function desligar() {
  const ok = await ui.confirmar({
    grupo: 'Calendário',
    titulo: 'Desligar o calendário?',
    mensagem: 'O calendário assinado para de receber novidades. Para tirá-lo da sua agenda, remova a assinatura no app de calendário.',
    confirmar: 'Desligar',
    perigo: true,
  })
  if (ok) await executar(async () => { await desligarCalendario(); url.value = null })
}

async function copiar() {
  await copiarTexto(url.value)
  ui.avisar('Link copiado')
}
</script>

<template>
  <CartaoAjuste
    titulo="No seu calendário"
    :selo="url ? 'Ligado' : ''"
    :ligado="Boolean(url)"
    descricao="Os episódios e as estreias do que você acompanha aparecem no Google Agenda ou no Calendário do iPhone, no dia certo."
  >
    <template #icone><IconeApp nome="calendario" /></template>
    <template v-if="!url" #acao>
      <button class="btn-secundario pequeno" type="button" :aria-busy="ocupado" :disabled="ocupado" @click="gerar">Gerar meu link</button>
    </template>

    <template v-if="url">
      <div class="aj-acoes">
        <a class="btn-secundario pequeno" :href="linkGoogleAgenda(url)" target="_blank" rel="noopener">Google Agenda</a>
        <a class="btn-secundario pequeno" :href="linkWebcal(url)">iPhone e Mac</a>
        <button class="btn-secundario pequeno" type="button" @click="copiar">Copiar link</button>
      </div>
      <p class="aj-nota">
        Assine uma vez e o calendário se atualiza sozinho (o Google Agenda pode levar algumas horas
        para mostrar o que mudou). No Outlook e em outros apps: adicionar calendário pela internet e
        cole o link. O link é só seu: quem tiver ele vê o que você acompanha.
      </p>
      <p v-if="!totalAcompanhados" class="aj-nota">
        Você ainda não acompanha nada: toque em <b>Acompanhar</b> na página de uma série ou de um filme.
      </p>
      <div class="aj-info">
        <button class="aj-link" type="button" :disabled="ocupado" @click="trocar">Trocar o link</button>
        <button class="aj-link aj-link-perigo" type="button" :disabled="ocupado" @click="desligar">Desligar</button>
      </div>
    </template>
    <p v-else class="aj-nota">Episódio novo, estreia de temporada e de filme: um evento por dia, com o link para a página no Must Watch.</p>
    <p v-if="erro" class="aj-erro" role="alert">{{ erro }}</p>
  </CartaoAjuste>
</template>
