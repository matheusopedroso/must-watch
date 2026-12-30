<script setup>
/*
 * Modais de dublagem da página do título, num lugar só:
 *  - dubladores de um ator (todos podem ver);
 *  - editar dubladores (admin), importar dublagem (admin), estúdios em lote (admin);
 *  - sugerir dublador/estúdio (quem tem convite).
 * A página abre pelo método exposto: modais.value.abrir('vendo' | 'editar' | 'sugerir' | 'importar' | 'estudios', ator?)
 *   reimportar uma página já conhecida: modais.value.abrir('importar', null, { pagina: 'Título da página' })
 *   importar um tópico do DubLanet: modais.value.abrir('importar', null, { dublanet: 43616 })
 *   com o filtro de estúdio do Elenco: modais.value.abrir('vendo', ator, { estudio: 'Megassom' }) (só os dele)
 *   com um outro papel buscado no Elenco: modais.value.abrir('vendo', ator, { papel: 'Gonbe' }) (vem em cima)
 */
import { computed, defineAsyncComponent, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useDublagensStore } from '@/stores/dublagens'
import { useUiStore } from '@/stores/ui'
import { idDaPessoa } from '@/utils/pessoaLocal'
import { versoesParaExibir } from '@/utils/fichaDublagem'
import { useJaAbriu } from '@/composables/useJaAbriu'
import { doEstudio } from '@/utils/estudiosDoElenco'
import { useEpocasDosEstudios } from '@/composables/useEpocasDosEstudios'

const ModalDublador = defineAsyncComponent(() => import('@/components/ModalDublador.vue'))
const ModalDubladores = defineAsyncComponent(() => import('@/components/ModalDubladores.vue'))
const ModalImportarDublagem = defineAsyncComponent(() => import('@/components/ModalImportarDublagem.vue'))
const ModalSugerirDublagem = defineAsyncComponent(() => import('@/components/ModalSugerirDublagem.vue'))
const ModalEstudiosLote = defineAsyncComponent(() => import('@/components/ModalEstudiosLote.vue'))

const props = defineProps({
  midia: { type: Object, default: null },
  elencoCompleto: { type: Array, default: () => [] },
})

const router = useRouter()
const dublagens = useDublagensStore()
const ui = useUiStore()

const atorVendo = ref(null)     // modal com todos os dubladores
const estudioVendo = ref('')    // ...ou só os do estúdio escolhido no filtro do Elenco
const papelVendo = ref('')      // o outro papel buscado no Elenco: vem em cima, destacado
const atorDublagem = ref(null)  // editando (admin)
const atorSugerindo = ref(null) // sugestão (usuário)
const importando = ref(false)
const paginaImportar = ref('') // Importar dublagem direto nesta página (Auditoria → Páginas que mudaram)
const topicoImportar = ref(null) // … ou direto neste tópico do DubLanet (o topo do título, admin)
const estudiosEmLote = ref(false)
// cada modal entra na página na primeira vez que abre (e o código dele só baixa aí)
const montarVendo = useJaAbriu(atorVendo)
const montarEditando = useJaAbriu(atorDublagem)
const montarSugerindo = useJaAbriu(atorSugerindo)
const montarImportando = useJaAbriu(importando)
const montarEstudios = useJaAbriu(estudiosEmLote)

const dubladoresDe = (p) => dublagens.dubladoresDe(props.midia?.chave, p?.id)
// as dublagens (versões) da ficha, para o editor marcar em qual cada voz está
const epocas = useEpocasDosEstudios(() => dublagens.fichaDe(props.midia?.chave)?.versoes)
const versoesDaFicha = computed(() => versoesParaExibir(dublagens.fichaDe(props.midia?.chave)?.versoes || [], [], { epocas: epocas.value })
  .map((v) => ({ id: v.id, rotulo: v.rotulo, estudio: v.estudio, ano: v.ano })))

function abrir(tipo, ator = null, { pagina = '', estudio = '', papel = '', dublanet = null } = {}) {
  if (tipo === 'vendo') { estudioVendo.value = estudio || ''; papelVendo.value = papel || ''; atorVendo.value = ator }
  else if (tipo === 'editar') atorDublagem.value = ator
  else if (tipo === 'sugerir') atorSugerindo.value = ator
  else if (tipo === 'importar') { paginaImportar.value = pagina; topicoImportar.value = dublanet; importando.value = true }
  else if (tipo === 'estudios') estudiosEmLote.value = true
}
defineExpose({ abrir })

function abrirDublador(d) {
  const idPessoa = idDaPessoa(d) // TMDB ou id local ("mw-nome")
  if (!idPessoa) return
  atorVendo.value = null
  router.push({ name: 'ator', params: { id: idPessoa } })
}

async function salvarDublador(lista) {
  const ator = atorDublagem.value
  if (!ator || !props.midia?.chave) return
  const r = await dublagens.definir(props.midia.chave, ator, lista, props.midia)
  const ok = r === true || Boolean(r?.ok)
  // r.aviso: o editor (pedido ao admin, obras que faltam hoje, limite do dia)
  ui.avisar(r?.aviso || (ok ? (lista.length ? 'Dubladores salvos ✓' : 'Dubladores removidos') : 'Não foi possível salvar'))
  atorDublagem.value = null
}

function aoEnviarSugestao() {
  atorSugerindo.value = null
  // ao reabrir o título, lê do Firestore (se a sugestão for aceita, aparece sem esperar o cache de 30 min)
  dublagens.esquecer([props.midia?.chave].filter(Boolean))
  ui.avisar('Sugestão enviada ✓ Obrigado!')
}

// desfazer: o modal manda quando a gravação deu certo (o aviso mostra o botão por 6 s)
function aoImportar({ importados, total, aviso, desfazer = null }) {
  importando.value = false
  if (aviso) { ui.avisar(aviso, { desfazer }); return }
  ui.avisar(importados === total
    ? `${importados} ${importados === 1 ? 'dublagem importada' : 'dublagens importadas'} ✓`
    : `${importados} de ${total} importadas — algumas falharam`, { desfazer })
}

function aoAplicarEstudios({ total, estudio, aviso }) {
  estudiosEmLote.value = false
  if (aviso) { ui.avisar(aviso); return }
  ui.avisar(`${estudio} definido em ${total} ${total === 1 ? 'dublador' : 'dubladores'} ✓`)
}
</script>

<template>
  <ModalDubladores
    v-if="montarVendo"
    :aberto="Boolean(atorVendo)"
    :ator="atorVendo"
    :titulo="midia?.titulo ?? ''"
    :lista="atorVendo ? doEstudio(dubladoresDe(atorVendo), estudioVendo) : []"
    :fonte="dublagens.fonteDe(midia?.chave)"
    :versoes="versoesDaFicha"
    :destaque="papelVendo"
    :obra="midia"
    @abrir="abrirDublador"
    @fechar="atorVendo = null"
  />

  <ModalDublador
    v-if="montarEditando"
    :aberto="Boolean(atorDublagem)"
    :ator="atorDublagem"
    :titulo="midia?.titulo ?? ''"
    :atuais="atorDublagem ? dubladoresDe(atorDublagem) : []"
    :temporadas="midia?.tipo === 'serie' ? (midia.temporadasDetalhes || []).map((t) => t.numero) : []"
    :versoes="versoesDaFicha"
    @salvar="salvarDublador"
    @fechar="atorDublagem = null"
  />

  <ModalImportarDublagem
    v-if="montarImportando"
    :aberto="importando"
    :midia="midia"
    :pagina="paginaImportar"
    :dublanet="topicoImportar"
    @concluido="aoImportar"
    @fechar="importando = false"
  />

  <ModalSugerirDublagem
    v-if="montarSugerindo"
    :aberto="Boolean(atorSugerindo)"
    :ator="atorSugerindo"
    :midia="midia"
    :atuais="atorSugerindo ? dubladoresDe(atorSugerindo) : []"
    @enviada="aoEnviarSugestao"
    @fechar="atorSugerindo = null"
  />

  <ModalEstudiosLote
    v-if="montarEstudios"
    :aberto="estudiosEmLote"
    :midia="midia"
    :elenco="elencoCompleto"
    @concluido="aoAplicarEstudios"
    @fechar="estudiosEmLote = false"
  />
</template>
