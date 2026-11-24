<script setup>
/*
 * "Ver tudo" dos trabalhos de uma pessoa (/ator/:id/trabalhos/:categoria, e /diretor/…): a lista
 * completa de uma categoria — Atuação, Títulos dublados, Atores dublados, Dubladores, Direção de
 * dublagem, Tradução… — com busca e ROLAGEM INFINITA (BotaoCarregarMais automático). A página da
 * pessoa mostra só as faixas, com um limite, e o "Ver tudo" de cada uma traz para cá.
 *
 * No topo, "‹ <nome>", a categoria e as categorias que a pessoa tem, para trocar sem voltar.
 * Os dados são os mesmos da página da pessoa (usePessoa, já em cache se você veio de lá); as
 * listas são os componentes das antigas abas (components/pessoa/Aba*.vue).
 */
import { useRankingPopular } from '@/composables/useRankingPopular'
import '@/assets/paginas/pessoaPagina.scss' // o CSS das páginas de pessoa (fora do CSS da primeira abertura)
import { computed, defineAsyncComponent, ref, watchEffect } from 'vue'
import { useRouter } from 'vue-router'
import { usePessoa } from '@/composables/usePessoa'
import { useContaStore } from '@/stores/conta'
import { useUiStore } from '@/stores/ui'
import { useDublagemDaPessoa } from '@/composables/useDublagemDaPessoa'
import { useCreditosFicha } from '@/composables/useCreditosFicha'
import { abasDaPessoa, rotulosDeCreditos } from '@/utils/pessoa'
import { rotaPessoa } from '@/utils/rotasPessoa'
import { plural } from '@/utils/midia'
import Abas from '@/components/Abas.vue'
import BotaoVoltar from '@/components/BotaoVoltar.vue'
import TopoPagina from '@/components/TopoPagina.vue'
import ErroCarregar from '@/components/ErroCarregar.vue'
import CreditoDublagem from '@/components/CreditoDublagem.vue'
import AbaVozes from '@/components/pessoa/AbaVozes.vue'
import AbaTitulosDublados from '@/components/pessoa/AbaTitulosDublados.vue'
import AbaPersonagens from '@/components/pessoa/AbaPersonagens.vue'
import { MAX_DESTAQUES, comDestaques, destaquesValidos, personagensDoDublador } from '@/utils/personagensDaObra'
import ModalAcoes from '@/components/ModalAcoes.vue'
import { useDublagensStore } from '@/stores/dublagens'
import { comVozOriginal, nomesJuntos } from '@/utils/vozOriginal'
import AbaCreditos from '@/components/pessoa/AbaCreditos.vue'
import ModaisTrabalhos from '@/components/pessoa/ModaisTrabalhos.vue'

const props = defineProps({
  papel: { type: String, default: 'ator' }, // ator | diretor
  categoria: { type: String, default: '' },
})
const ehDiretor = props.papel === 'diretor'
const router = useRouter()

const modais = ref(null)
const { id, pessoa, erro, tentarDeNovo, dublagens, dubladoresDoAtor, vozesAdicionais, perfilDublador, recarregarDublagem } = usePessoa(props.papel, { aoTrocar: () => modais.value?.fechar() })
const { vozes, atoresDublados, titulos } = useDublagemDaPessoa(dubladoresDoAtor, dublagens, vozesAdicionais)
const rankingPopular = useRankingPopular() // os títulos mais populares primeiro (utils/popularidade.js)
// os em destaque (escolhidos à mão na página do dublador) primeiro, como lá
// mais os de voz original em obra brasileira (utils/vozOriginal.js), dos créditos do TMDB
const titulosComOriginais = computed(() => comVozOriginal(titulos.value, pessoa.value))
const personagens = computed(() => comDestaques(personagensDoDublador(titulosComOriginais.value, rankingPopular.value), perfilDublador.value?.personagensDestaque))

/*
 * Admin, em Atuação: "É voz original" na obra brasileira que o TMDB não marcou como voz (TV Colosso):
 * cadastra o papel com a própria pessoa como a voz (services/vozOriginal.js) e relê o índice.
 */
const conta = useContaStore()
const ui = useUiStore()
const vozesOriginais = computed(() => (conta.usuario?.admin
  ? new Set(titulosComOriginais.value.filter((t) => t.atores?.some((a) => a.vozOriginal)).map((t) => t.chave))
  : null))
const marcandoVoz = ref('')
async function marcarVozOriginal(obra) {
  if (marcandoVoz.value || !pessoa.value) return
  // vários nomes num crédito só ("Capachão e Borges"): separa em personagens, se o admin confirmar
  // ("e" também aparece dentro de um nome)
  let personagem = obra.personagem
  const nomes = nomesJuntos(personagem)
  if (nomes.length) {
    const separar = await ui.confirmar({
      titulo: `Separar em ${nomes.length} personagens?`,
      mensagem: `“${obra.personagem}” vira ${nomes.map((n) => `“${n}”`).join(', ')}, cada um com o próprio cartão e a própria página.`,
      confirmar: 'Separar',
      cancelar: 'Manter um só',
    })
    if (separar) personagem = nomes.join(' / ')
  }
  marcandoVoz.value = obra.chave
  try {
    const { cadastrarVozOriginal } = await import('@/services/vozOriginal')
    const r = await cadastrarVozOriginal(obra, pessoa.value, personagem)
    if (r?.ok === false) throw new Error(r.aviso || 'não gravou')
    await recarregarDublagem(String(id.value))
    ui.avisar(`${personagem.replace(/ \/ /g, ', ')} em ${obra.titulo}: voz original ✓`)
  } catch (e) {
    ui.avisar(`Não deu para marcar agora (${e?.message || e})`)
  } finally {
    marcandoVoz.value = ''
  }
}
/*
 * Admin, em Personagens: o "⋮" de cada card — destacar (no fim ou em 1º), tirar do destaque e trocar a
 * imagem, sem abrir o "Ordenar" da página do dublador. Grava a mesma lista (perfil do dublador →
 * personagensDestaque, 1 gravação); a imagem é o mesmo modal (ModalImagemPersonagem).
 */
const ModalImagemPersonagem = defineAsyncComponent(() => import('@/components/pessoa/ModalImagemPersonagem.vue'))
const acoesDe = ref(null) // o personagem com o menu aberto
const trocandoImagem = ref(null)
const salvandoDestaque = ref(false)
const destaquesAtuais = computed(() => destaquesValidos(perfilDublador.value?.personagensDestaque))
const opcoesPersonagem = computed(() => {
  const p = acoesDe.value
  if (!p) return []
  const lista = destaquesAtuais.value
  const posicao = lista.indexOf(p.chave)
  const cheio = lista.length >= MAX_DESTAQUES
  return [
    posicao < 0 && { id: 'destacar', icone: 'estrela', rotulo: 'Destacar', descricao: cheio ? `Já são ${MAX_DESTAQUES} em destaque: tire um antes` : `Entra no fim dos destaques (${lista.length + 1}º)`, desativado: cheio },
    posicao !== 0 && { id: 'primeiro', icone: 'estrela', rotulo: 'Destacar em 1º', descricao: posicao > 0 ? `Hoje é o ${posicao + 1}º` : 'Vai para a frente de todos', desativado: posicao < 0 && cheio },
    posicao >= 0 && { id: 'tirar', icone: 'fechar', rotulo: 'Tirar do destaque', descricao: `Hoje é o ${posicao + 1}º; volta para a ordem da popularidade` },
    { id: 'imagem', icone: 'imagem', rotulo: 'Trocar imagem', descricao: 'Escolher do TMDB ou enviar do aparelho' },
  ].filter(Boolean)
})
async function salvarDestaques(nova, aviso) {
  if (salvandoDestaque.value) return
  salvandoDestaque.value = true
  try {
    const destaques = destaquesValidos(nova)
    const ok = await useDublagensStore().salvarDestaquesDoDublador(String(id.value), destaques)
    if (!ok) throw new Error('não salvou')
    perfilDublador.value = { ...(perfilDublador.value || {}), personagensDestaque: destaques }
    ui.avisar(aviso)
  } catch {
    ui.avisar('Não deu para salvar o destaque agora. Tente de novo.', { icone: 'aviso' })
  } finally {
    salvandoDestaque.value = false
  }
}
function escolherAcaoPersonagem(acao) {
  const p = acoesDe.value
  if (!p) return
  const sem = destaquesAtuais.value.filter((c) => c !== p.chave)
  if (acao === 'destacar') salvarDestaques([...sem, p.chave], `${p.nome} em destaque ✓`)
  else if (acao === 'primeiro') salvarDestaques([p.chave, ...sem], `${p.nome} em 1º ✓`)
  else if (acao === 'tirar') salvarDestaques(sem, `${p.nome} saiu do destaque`)
  else if (acao === 'imagem') trocandoImagem.value = p
}
async function imagemTrocada() {
  trocandoImagem.value = null
  ui.avisar('Imagem do personagem trocada ✓')
  await recarregarDublagem(String(id.value)) // relê o índice do dublador (com a imagem nova)
}

const creditosFicha = useCreditosFicha(() => pessoa.value?.nome)
const rotulosCreditos = rotulosDeCreditos(ehDiretor)
const ROTULO_FICHA = { dirDublagem: 'Direção de dublagem', traducao: 'Tradução' }
const creditos = computed(() => pessoa.value?.creditos || {})

/* as categorias que esta pessoa tem (as mesmas das antigas abas, com o total) */
const categorias = computed(() => abasDaPessoa({
  rotulos: rotulosCreditos,
  creditos: creditos.value,
  dublados: atoresDublados.value.length,
  titulos: titulos.value.length,
  personagens: personagens.value.length,
  vozes: vozes.value.length,
  dirDublagem: creditosFicha.direcao.value.length,
  traducao: creditosFicha.traducao.value.length,
}))
// a da URL; desconhecida (ou que a pessoa não tem), a primeira que ela tem
const atual = computed(() => {
  const ids = categorias.value.map((c) => c.id)
  return ids.includes(props.categoria) ? props.categoria : ids[0] || props.categoria
})
const nomeDaRota = ehDiretor ? 'trabalhos-diretor' : 'trabalhos-ator'
const aba = computed({
  get: () => atual.value,
  set: (categoria) => { if (categoria !== atual.value) router.replace({ name: nomeDaRota, params: { id: id.value, categoria } }) },
})
const info = computed(() => categorias.value.find((c) => c.id === atual.value) || null)
const rotulo = computed(() => info.value?.rotulo || rotulosCreditos[atual.value] || ROTULO_FICHA[atual.value] || 'Trabalhos')
const voltarPara = computed(() => rotaPessoa(id.value, null, props.papel))

watchEffect(() => {
  if (pessoa.value?.nome) document.title = `${rotulo.value} de ${pessoa.value.nome} — Must Watch`
})
</script>

<template>
  <!-- .ator-page: o visual das listas é o da página da pessoa (paginas/_pessoa.scss) -->
  <div class="trabalhos-pessoa ator-page">
    <ErroCarregar v-if="erro" :tipo="erro" o-que="os trabalhos" :reserva="voltarPara" @tentar="tentarDeNovo" />

    <template v-else>
      <!-- o topo das telas (TopoPagina): título e resumo à esquerda, as categorias à direita -->
      <TopoPagina :titulo="rotulo" :resumo="info ? `${pessoa?.nome} · ${plural(info.total, 'item', 'itens')}` : ''">
        <template #voltar><BotaoVoltar :para="voltarPara" :rotulo="pessoa?.nome || 'Voltar'" /></template>
        <template v-if="categorias.length > 1" #direita>
          <Abas v-model="aba" :abas="categorias" rotulo="Categorias de trabalho" direita />
        </template>
      </TopoPagina>

      <div v-if="pessoa" class="conteudo">
        <AbaVozes
          v-if="atual === 'dubladores'"
          :key="`vozes-${id}`"
          :grupos="vozes"
          rotulo="Dubladores"
          singular="dublador"
          plural="dubladores"
          placeholder="Buscar por dublador, título ou personagem"
          vazio="Nenhum dublador encontrado para essa busca."
          infinita
          @abrir="modais?.abrirVoz($event)"
        />
        <AbaVozes
          v-else-if="atual === 'dublados'"
          :key="`dublados-${id}`"
          :grupos="atoresDublados"
          rotulo="Atores dublados"
          singular="ator"
          plural="atores"
          placeholder="Buscar por ator, título ou personagem"
          vazio="Nenhum ator encontrado para essa busca."
          infinita
          @abrir="modais?.abrirVoz($event)"
        />
        <AbaTitulosDublados
          v-else-if="atual === 'titulos'"
          :key="`titulos-${id}`"
          :titulos="titulos"
          :nome-pessoa="pessoa?.nome || ''"
          infinita
          @abrir="modais?.abrirTitulo($event)"
        />
        <AbaPersonagens
          v-else-if="atual === 'personagens'"
          :key="`personagens-${id}`"
          :personagens="personagens"
          :admin="Boolean(conta.usuario?.admin)"
          infinita
          @acoes="acoesDe = $event"
        />
        <AbaCreditos
          v-else-if="rotulosCreditos[atual]"
          :key="`creditos-${id}-${atual}`"
          :aba="atual"
          :rotulo="rotulo"
          :obras="creditos[atual] || []"
          :tem-adulto-oculto="Boolean(pessoa.obras?.some((obra) => obra.adulto))"
          :vozes-originais="vozesOriginais"
          :marcando-voz="marcandoVoz"
          infinita
          @episodios="modais?.abrirEpisodios($event)"
          @voz-original="marcarVozOriginal"
        />
        <!-- direção e tradução das dublagens: o mesmo cartão de crédito, com "Delart · 2011" -->
        <AbaCreditos
          v-else-if="ROTULO_FICHA[atual]"
          :key="`ficha-${id}-${atual}`"
          :aba="atual"
          :rotulo="rotulo"
          :obras="atual === 'dirDublagem' ? creditosFicha.direcao.value : creditosFicha.traducao.value"
          infinita
        />

        <CreditoDublagem v-if="['dubladores', 'dublados', 'titulos', 'personagens'].includes(atual)" />
      </div>

      <div v-else class="conteudo d-grid gap-sx" aria-busy="true">
        <div v-for="n in 6" :key="n" class="esqueleto linha-esq" />
      </div>
    </template>

    <ModaisTrabalhos ref="modais" :pessoa="pessoa" />
    <!-- admin, em Personagens: o menu de cada card e o "Trocar imagem" -->
    <ModalAcoes
      :aberto="Boolean(acoesDe)"
      :titulo="acoesDe?.nome || ''"
      :subtitulo="acoesDe ? acoesDe.obras.map((o) => o.titulo).slice(0, 3).join(', ') : ''"
      :opcoes="opcoesPersonagem"
      @escolher="escolherAcaoPersonagem"
      @fechar="acoesDe = null"
    />
    <ModalImagemPersonagem
      v-if="trocandoImagem"
      :aberto="Boolean(trocandoImagem)"
      :personagem="trocandoImagem"
      @fechar="trocandoImagem = null"
      @salvo="imagemTrocada"
    />
  </div>
</template>

<style scoped>
.trabalhos-pessoa { padding-bottom: 48px; }
/* na largura da Início, como a Biblioteca e as Listas (dobrado: vence o .ator-page .conteudo) */
.trabalhos-pessoa .conteudo {
  width: min(var(--largura-conteudo), calc(100% - 2 * var(--margem-lateral)));
  margin: 0 auto;
}
.linha-esq { height: 72px; border-radius: var(--raio); }
</style>
