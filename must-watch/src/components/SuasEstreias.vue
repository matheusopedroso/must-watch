<script setup>
/*
 * Início: "Suas estreias" — junta duas coisas numa faixa só:
 *   1. das séries que você vê (episódio visto ou em Assistidos, as 20 mais recentes): o episódio que
 *      saiu nos últimos 7 dias e você não viu ("Novo") e o dos próximos 7 dias
 *   2. os títulos que você ACOMPANHA (botão Acompanhar na página do título): filme, série inteira ou
 *      só uma temporada, mesmo que ainda não tenha saído, com a data de lançamento (do próximo
 *      episódio, ou do 1º episódio da temporada), a qualquer distância
 * Séries pausadas ficam de fora. Ordem: o que acabou de sair → o que vem (mais perto antes) → sem data.
 * Custo: só TMDB (resumo de cada série e a data de cada filme acompanhado, em cache); nada no Firestore.
 * Os dados vêm do stores/avisos.js (compartilhados com os Avisos); regras em src/utils/inicio.js.
 */
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import FaixaTitulos from './FaixaTitulos.vue'
import { useAvisosStore } from '@/stores/avisos'
import { useUiStore } from '@/stores/ui'
import { rotuloEstreia } from '@/utils/midia'
import { destinoDaEstreia } from '@/utils/avisos'

const router = useRouter()
const ui = useUiStore()
// os dados ficam no store (os mesmos dos Avisos e da bolinha do Perfil): carrega uma vez só
const avisos = useAvisosStore()
avisos.iniciar()

const itens = computed(() => avisos.estreias.map((e) => ({
  ...e,
  chave: e.episodio ? `${e.chave}:s${e.temporada}e${e.episodio}` : e.chave,
  chaveTitulo: e.chave,
  info: e.episodio
    ? `T${e.temporada} · E${e.episodio}${e.nome ? ` · ${e.nome}` : ''}`
    : e.temporadaEstreia ? `Estreia da temporada ${e.temporadaEstreia}` : e.filme ? 'Filme' : 'Estreia da série',
  selo: e.semData ? 'Sem data' : e.novo ? (e.episodio ? 'Novo' : 'Estreou') : rotuloEstreia(e.data),
  seloClasse: e.novo ? 'novo' : '',
})))

function abrir(e) {
  const destino = destinoDaEstreia(e)
  if (destino) router.push(destino)
  else ui.abrirDetalhes({ chave: e.chaveTitulo, tipo: e.tipo, id: e.id, titulo: e.titulo })
}
</script>

<template>
  <FaixaTitulos
    id="suas-estreias"
    secao-inicio="estreias"
    titulo="Suas estreias"
    icone="◷"
    formato="cena"
    :itens="itens"
    :minimo="1"
    rotulo="Episódios novos e estreias dos títulos que você acompanha"
    @abrir="abrir"
  />
</template>
