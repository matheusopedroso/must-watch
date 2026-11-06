<script setup>
/*
 * Início: "Filmes grátis nos streamings" — filmes bem avaliados que dá para ver de graça no Brasil
 * (com anúncios ou gratuitos: Pluto TV, Mercado Play, Plex…), para quem não quer mais uma assinatura.
 * Só FILMES: série "grátis" costuma ser só o 1º episódio, e o selo enganaria.
 * Lojas de aluguel (Apple TV, Google Play, Amazon Video) às vezes aparecem como "grátis" por um
 * período de teste: esses ficam de fora — só entra quem tem um serviço grátis de verdade.
 * Custo: 1 consulta ao TMDB (discover, em cache) + onde assistir em ondas de 15 (em cache) —
 * normalmente uma onda só. E a faixa só se monta ao chegar perto da tela (SecaoPreguicosa.vue),
 * então quem não rola até aqui não paga nada disso.
 * Nenhuma leitura no Firestore. Já assistidos ficam de fora. Junto da faixa "Agora na Pluto TV" (ao vivo).
 */
import { onMounted, ref } from 'vue'
import FaixaTitulos from './FaixaTitulos.vue'
import { descobrir, ondeAssistir } from '@/services/tmdb/descoberta'
import { temChave } from '@/services/tmdb/cliente'
import { useHistoricoStore } from '@/stores/historico'
import { useUiStore } from '@/stores/ui'
import { analisarProvedor } from '@/utils/provedores'
import { useFaixaMidias } from '@/composables/useFaixaMidias'
import { useConfigStore } from '@/stores/config'
import { infoDoTitulo } from '@/utils/aparencia'

const LOJAS = new Set([2, 3, 10]) // Apple TV (loja), Google Play Filmes, Amazon Video
const MAXIMO = 15

const historico = useHistoricoStore()
const ui = useUiStore()
const config = useConfigStore()
const filmes = ref([]) // [{ ...midia, servico }] só os que têm serviço grátis de verdade

const PARAMS = {
  watch_region: 'BR',
  with_watch_monetization_types: 'free|ads',
  sort_by: 'popularity.desc',
  'vote_average.gte': 6.5,
  'vote_count.gte': 300,
}

/*
 * O "onde assistir" vem em ONDAS de MAXIMO, não de uma vez.
 *
 * O discover já garante que o filme é grátis no Brasil; esta consulta serve só para saber o
 * NOME do serviço e para derrubar loja disfarçada de grátis — e quase todo candidato sobrevive
 * a esse filtro. Pedir 24 para preencher 15 era pagar nove consultas a mais em toda abertura
 * da faixa. Agora pede 15, e só volta ao poço se faltar; no pior caso gasta o mesmo de antes.
 */
onMounted(async () => {
  if (!temChave()) return
  try {
    const { midias } = await descobrir('filme', PARAMS)
    const candidatos = midias.filter((m) => m.poster && !historico.jaAssistiu(m.chave)).slice(0, 24)
    const escolhidos = []
    for (let i = 0; i < candidatos.length && escolhidos.length < MAXIMO; i += MAXIMO) {
      const onda = candidatos.slice(i, i + MAXIMO)
      // em ondas, de propósito: a 2ª onda só é pedida se a 1ª não encher as vagas
      const provedores = await Promise.all(onda.map((m) => ondeAssistir(m.tipo, m.id)))
      onda.forEach((m, j) => {
        const livres = [...(provedores[j]?.gratis || []), ...(provedores[j]?.anuncios || [])]
        const gratis = livres.find((p) => !LOJAS.has(p.id))
        if (gratis) escolhidos.push({ ...m, servico: { nome: analisarProvedor(gratis.nome).nome, logo: gratis.logo || null } })
      })
    }
    filmes.value = escolhidos
  } catch { filmes.value = [] }
})

const { formato, itens } = useFaixaMidias(
  () => filmes.value.filter((m) => !historico.jaAssistiu(m.chave)).slice(0, MAXIMO),
  // o serviço vai no canto do pôster (o logo); embaixo do nome, a mesma linha das outras faixas
  (m) => ({ selo: 'Grátis', seloClasse: 'gratis', servico: m.servico, info: infoDoTitulo(m, config.aparencia) || (m.servico?.logo ? '' : m.servico?.nome) }),
)
</script>

<template>
  <FaixaTitulos
    id="gratis-streamings"
    secao-inicio="gratis"
    titulo="Filmes grátis nos streamings"
    icone="◎"
    :itens="itens"
    :formato="formato"
    rotulo="Filmes para ver de graça, com anúncios"
    @abrir="ui.abrirDetalhes"
  />
</template>
