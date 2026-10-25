<script setup>
/*
 * Os modais das listas de trabalho de uma pessoa: as obras de um dublador/ator (ModalVozObras), os
 * atores dublados num título (ModalTituloDublado) e os episódios dela numa série
 * (ModalEpisodiosPessoa). A tela "Ver tudo" (TrabalhosPessoaView) usa:
 *
 *   <ModaisTrabalhos ref="modais" :pessoa="pessoa" />
 *   modais.abrirVoz(grupo) · modais.abrirTitulo(titulo) · modais.abrirEpisodios(obra)
 *
 * Abrir uma obra ou outra pessoa daqui fecha os modais e navega.
 */
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { resumoSerie } from '@/services/tmdb/series'
import { useUiStore } from '@/stores/ui'
import ModalVozObras from '@/components/pessoa/ModalVozObras.vue'
import ModalTituloDublado from '@/components/pessoa/ModalTituloDublado.vue'
import ModalEpisodiosPessoa from '@/components/ModalEpisodiosPessoa.vue'

defineProps({
  pessoa: { type: Object, default: null }, // { id, nome }
})

const router = useRouter()
const ui = useUiStore()

const voz = ref(null)
const titulo = ref(null)
const episodios = ref(null) // { serieId, titulo, temporadas, personagem }
const abrindo = ref(null) // chave da série enquanto busca as temporadas

function fechar() {
  voz.value = null
  titulo.value = null
}
function abrirObra(obra) {
  fechar()
  ui.abrirDetalhes(obra)
}
function abrirPessoa(id) {
  if (!id) return
  fechar()
  router.push({ name: 'ator', params: { id } })
}
async function abrirEpisodios(obra) {
  if (!obra?.id || abrindo.value) return
  abrindo.value = obra.chave
  try {
    const serie = await resumoSerie(obra.id)
    episodios.value = { serieId: Number(obra.id), titulo: obra.titulo, temporadas: serie?.seasons || [], personagem: obra.personagem || null }
  } catch {
    ui.avisar('Não deu para carregar as temporadas desta série')
  } finally {
    abrindo.value = null
  }
}

defineExpose({
  abrirVoz: (g) => { voz.value = g },
  abrirTitulo: (t) => { titulo.value = t },
  abrirEpisodios,
  fechar,
})
</script>

<template>
  <ModalVozObras :voz="voz" :nome-pessoa="pessoa?.nome || ''" @abrir-obra="abrirObra" @abrir-pessoa="abrirPessoa" @fechar="voz = null" />
  <ModalTituloDublado :titulo="titulo" :nome-pessoa="pessoa?.nome || ''" @abrir-obra="abrirObra" @abrir-pessoa="abrirPessoa" @fechar="titulo = null" />
  <ModalEpisodiosPessoa
    :aberto="Boolean(episodios)"
    :serie-id="episodios?.serieId ?? null"
    :temporadas="episodios?.temporadas ?? []"
    :titulo-serie="episodios?.titulo ?? ''"
    :pessoa="episodios && pessoa ? { id: pessoa.id, nome: pessoa.nome, personagem: episodios.personagem } : null"
    @fechar="episodios = null"
  />
</template>
