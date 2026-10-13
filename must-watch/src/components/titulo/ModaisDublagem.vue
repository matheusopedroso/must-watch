<script setup>
/*
 * Modais de dublagem da página do título, num lugar só:
 *  - dubladores de um ator (todos podem ver);
 *  - editar dubladores (admin), importar dublagem (admin), estúdios em lote (admin);
 *  - sugerir dublador/estúdio (quem tem convite).
 * A página abre pelo método exposto: modais.value.abrir('vendo' | 'editar' | 'sugerir' | 'importar' | 'estudios', ator?)
 */
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useDublagensStore } from '@/stores/dublagens'
import { useUiStore } from '@/stores/ui'
import { idDaPessoa } from '@/utils/pessoaLocal'
import { versoesParaExibir } from '@/utils/fichaDublagem'
import ModalDublador from '@/components/ModalDublador.vue'
import ModalDubladores from '@/components/ModalDubladores.vue'
import ModalImportarDublagem from '@/components/ModalImportarDublagem.vue'
import ModalSugerirDublagem from '@/components/ModalSugerirDublagem.vue'
import ModalEstudiosLote from '@/components/ModalEstudiosLote.vue'

const props = defineProps({
  midia: { type: Object, default: null },
  elencoCompleto: { type: Array, default: () => [] },
})

const router = useRouter()
const dublagens = useDublagensStore()
const ui = useUiStore()

const atorVendo = ref(null)     // modal com todos os dubladores
const atorDublagem = ref(null)  // editando (admin)
const atorSugerindo = ref(null) // sugestão (usuário)
const importando = ref(false)
const estudiosEmLote = ref(false)

const dubladoresDe = (p) => dublagens.dubladoresDe(props.midia?.chave, p?.id)
// as dublagens (versões) da ficha, para o editor marcar em qual cada voz está
const versoesDaFicha = computed(() => versoesParaExibir(dublagens.fichaDe(props.midia?.chave)?.versoes || [])
  .map((v) => ({ id: v.id, rotulo: v.rotulo, estudio: v.estudio })))

function abrir(tipo, ator = null) {
  if (tipo === 'vendo') atorVendo.value = ator
  else if (tipo === 'editar') atorDublagem.value = ator
  else if (tipo === 'sugerir') atorSugerindo.value = ator
  else if (tipo === 'importar') importando.value = true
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
  const ok = await dublagens.definir(props.midia.chave, ator, lista, props.midia)
  ui.avisar(ok ? (lista.length ? 'Dubladores salvos ✓' : 'Dubladores removidos') : 'Não foi possível salvar')
  atorDublagem.value = null
}

function aoEnviarSugestao() {
  atorSugerindo.value = null
  // ao reabrir o título, lê do Firestore (se a sugestão for aceita, aparece sem esperar o cache de 30 min)
  dublagens.esquecer([props.midia?.chave].filter(Boolean))
  ui.avisar('Sugestão enviada ✓ Obrigado!')
}

function aoImportar({ importados, total }) {
  importando.value = false
  ui.avisar(importados === total
    ? `${importados} ${importados === 1 ? 'dublagem importada' : 'dublagens importadas'} ✓`
    : `${importados} de ${total} importadas — algumas falharam`)
}

function aoAplicarEstudios({ total, estudio }) {
  estudiosEmLote.value = false
  ui.avisar(`${estudio} definido em ${total} ${total === 1 ? 'dublador' : 'dubladores'} ✓`)
}
</script>

<template>
  <ModalDubladores
    :aberto="Boolean(atorVendo)"
    :ator="atorVendo"
    :titulo="midia?.titulo ?? ''"
    :lista="atorVendo ? dubladoresDe(atorVendo) : []"
    :fonte="dublagens.fonteDe(midia?.chave)"
    @abrir="abrirDublador"
    @fechar="atorVendo = null"
  />

  <ModalDublador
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
    :aberto="importando"
    :midia="midia"
    @concluido="aoImportar"
    @fechar="importando = false"
  />

  <ModalSugerirDublagem
    :aberto="Boolean(atorSugerindo)"
    :ator="atorSugerindo"
    :midia="midia"
    :atuais="atorSugerindo ? dubladoresDe(atorSugerindo) : []"
    @enviada="aoEnviarSugestao"
    @fechar="atorSugerindo = null"
  />

  <ModalEstudiosLote
    :aberto="estudiosEmLote"
    :midia="midia"
    :elenco="elencoCompleto"
    @concluido="aoAplicarEstudios"
    @fechar="estudiosEmLote = false"
  />
</template>
