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
 *
 * O "⋮" de cada card tem só as duas ações que querem dizer alguma coisa AQUI (ver opcoesMenu):
 * marcar o que já saiu como visto, e a saída da faixa — que é diferente conforme o card veio de
 * algo que você acompanha ou de uma série que você só assiste.
 */
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import FaixaTitulos from './FaixaTitulos.vue'
import ModalAcoes from './ModalAcoes.vue'
import { useAvisosStore } from '@/stores/avisos'
import { useAcompanhamentoStore } from '@/stores/acompanhamento'
import { useHistoricoStore } from '@/stores/historico'
import { useUiStore } from '@/stores/ui'
import { rotuloEstreia } from '@/utils/midia'
import { destinoDaEstreia } from '@/utils/avisos'

const router = useRouter()
const ui = useUiStore()
const acompanhamento = useAcompanhamentoStore()
const historico = useHistoricoStore()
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

/* ── o "⋮" do card ── */
const itemMenu = ref(null)

/*
 * Duas ações, e as duas dependem do card:
 *   "Já assisti"  só no que JÁ SAIU (`novo`). No que estreia semana que vem não existe opção
 *                 de ter assistido, e uma opção que não se pode usar é pior que nenhuma.
 *   a saída       muda conforme a origem: o que você ACOMPANHA se desliga pelo acompanhar
 *                 (hoje só dá para fazer isso abrindo a página do título); o episódio de uma
 *                 série que você só assiste sai pausando a série.
 * "Onde assistir" ficou de fora de propósito: nos cards futuros seria um link para o nada.
 */
const opcoesMenu = computed(() => {
  const e = itemMenu.value
  if (!e) return []
  return [
    e.novo && {
      id: 'visto',
      icone: 'visto',
      rotulo: 'Já assisti',
      descricao: e.episodio ? 'Marca o episódio e tira daqui' : 'Entra em Assistidos e sai daqui',
    },
    e.origem === 'acompanhado'
      ? {
        id: 'desacompanhar',
        icone: 'sino',
        rotulo: 'Parar de acompanhar',
        descricao: 'Sai desta faixa e dos avisos de estreia',
        perigo: true,
      }
      : {
        id: 'pausar',
        icone: 'pausar',
        rotulo: 'Pausar série',
        descricao: 'Sai daqui e do Continuar assistindo até você retomar',
        perigo: true,
      },
  ].filter(Boolean)
})

const midiaDo = (e) => ({
  chave: e.chaveTitulo,
  tipo: e.tipo === 'filme' ? 'filme' : 'serie',
  id: e.id,
  titulo: e.titulo,
  poster: e.poster || null,
})

async function marcarVisto(e) {
  if (!(await ui.exigirLogin('visto', () => marcarVisto(e)))) return
  if (e.episodio) historico.marcarEpisodio(e.chaveTitulo, e.temporada, e.episodio, midiaDo(e))
  else historico.marcar(midiaDo(e), 'hoje')
  ui.avisar(`“${e.titulo}” marcado como visto ✓`)
}

function desacompanhar(e) {
  // a chave do acompanhar, que pode ser de temporada ("serie:1:t2") — ver chaveSeguida em inicio.js
  const chave = e.chaveSeguida || e.chaveTitulo
  const voltar = () => acompanhamento.alternarAcompanhar({ ...midiaDo(e), chave })
  acompanhamento.alternarAcompanhar({ ...midiaDo(e), chave })
  ui.avisar(`Você não acompanha mais “${e.titulo}”`, { desfazer: voltar })
}

function pausar(e) {
  const midia = midiaDo(e)
  acompanhamento.alternarPausa(midia)
  ui.avisar(`“${e.titulo}” pausada`, { desfazer: () => acompanhamento.alternarPausa(midia) })
}

function escolherMenu(acao) {
  const e = itemMenu.value
  if (!e) return
  if (acao === 'visto') marcarVisto(e)
  else if (acao === 'desacompanhar') desacompanhar(e)
  else if (acao === 'pausar') pausar(e)
  itemMenu.value = null
}
</script>

<template>
  <FaixaTitulos
    id="suas-estreias"
    secao-inicio="estreias"
    titulo="Suas estreias"
    :total="itens.length || null"
    icone="◷"
    formato="cena"
    :itens="itens"
    :minimo="1"
    com-menu
    rotulo="Episódios novos e estreias dos títulos que você acompanha"
    @abrir="abrir"
    @menu="itemMenu = $event"
  />

  <ModalAcoes
    :aberto="Boolean(itemMenu)"
    :titulo="itemMenu?.titulo"
    :subtitulo="itemMenu?.info || ''"
    :opcoes="opcoesMenu"
    @escolher="escolherMenu"
    @fechar="itemMenu = null"
  />
</template>
