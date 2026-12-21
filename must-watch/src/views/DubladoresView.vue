<script setup>
/*
 * Todos os dubladores cadastrados, no padrão das telas de conteúdo: TopoPagina + BarraFiltros (busca,
 * Ordenar) + grade de retratos em pé (pessoa/RetratoVoz.vue, 6 por linha), "N títulos" no canto e o
 * principal título embaixo. Ordem padrão: mais títulos (utils/ordemPorTitulos.js);
 * A → Z no "Ordenar". Carrega de 48 em 48, sozinho ao chegar perto do fim.
 * Desativados (homônimos, duplicados) não aparecem para o público.
 * "Em memória" (para todos): os que faleceram, com a foto em preto e branco — a marca vem do
 * índice (utils/indiceBusca.js → marcaDeFalecimento), sem leitura a mais.
 * Admin: vê os desativados com selo, filtra os sem TMDB (criados pela importação)
 * e, pelo menu de cada cartão, age sobre o dublador (composables/useAcoesDublador.js).
 * Regras e textos: utils/dubladores.js.
 * Filtro, ordem e busca ficam na URL (?filtro=memoria&ordem=az&q=goku; composables/useEstadoNaUrl.js).
 * Busca por personagem: "Goku" traz quem dubla o Goku, com "Voz de Goku · Dragon Ball Z" embaixo
 * (o índice de personagens da Busca: a parte das 2 primeiras letras, guardada na sessão).
 * Ordem com busca: o nome bate → dubla o personagem → título ou estúdio.
 */
import Carregando from '@/components/Carregando.vue'
import { computed, defineAsyncComponent, onMounted, ref, shallowRef, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useLocalStorage, watchDebounced } from '@vueuse/core'
import { buscarPersonagens, carregarIndiceAmostrasVoz, montarIndiceAmostrasVoz } from '@/repositorios/indices'
import { ehAudio } from '@/utils/amostrasVoz'
import { useEstadoNaUrl } from '@/composables/useEstadoNaUrl'
import { irPara, rotaPessoa } from '@/utils/rotasPessoa'
import { useContaStore } from '@/stores/conta'
import { useDubladoresStore } from '@/stores/dubladores'
import { usePessoasStore } from '@/stores/pessoas'
import { useUiStore } from '@/stores/ui'
import { useListaPesquisavel } from '@/composables/useListaPesquisavel'
import { useAcoesDublador } from '@/composables/useAcoesDublador'
import { ehIdLocal } from '@/utils/pessoaLocal'
import { motivoDoNomeSuspeito, nomeSuspeito } from '@/utils/nomeDePessoa'
import { chaveDoPar, duplicadosDeNomeIgual, duplicadosParecidos } from '@/utils/dubladorParecido'
import {
  FILTROS_ADMIN, FILTROS_DUBLADORES, ORDENS_DUBLADORES, apareceNaLista, linhaDoPersonagem, opcoesDoDublador, ordenarDubladores,
  prioridadeNaBusca, resumoDoDublador as resumo, resumoDoParecido, vozesDosPersonagens,
} from '@/utils/dubladores'
import { marcaDeFalecimento } from '@/utils/indiceBusca'
import { opcoesDeOrdemPorTitulos } from '@/utils/ordemPorTitulos'
import { useColunasGrade } from '@/composables/useColunasGrade'
import BotaoAtualizar from '@/components/BotaoAtualizar.vue'
import BotaoCarregarMais from '@/components/BotaoCarregarMais.vue'
import BotaoMaisAcoes from '@/components/BotaoMaisAcoes.vue'
import BuscaLista from '@/components/BuscaLista.vue'
import TopoPagina from '@/components/TopoPagina.vue'
import BarraFiltros from '@/components/BarraFiltros.vue'
import BotaoOrdenar from '@/components/BotaoOrdenar.vue'
import RetratoVoz from '@/components/pessoa/RetratoVoz.vue'
import ModalAcoes from '@/components/ModalAcoes.vue'
import { plural } from '@/utils/numeros'
// "Consertar nomes" (admin): só carrega quando abre
const ModalConsertarNomes = defineAsyncComponent(() => import('@/components/admin/ModalConsertarNomes.vue'))
// "Limpar sem obras" (admin): só carrega quando abre
const ModalLimparSemObras = defineAsyncComponent(() => import('@/components/admin/ModalLimparSemObras.vue'))

const router = useRouter()
const conta = useContaStore()
const dubladores = useDubladoresStore()
const pessoas = usePessoasStore()
const ui = useUiStore()
const ehAdmin = computed(() => Boolean(conta.usuario?.admin))

const carregando = ref(false)
const consertandoNomes = ref(false)
const limpandoSemObras = ref(false)
const filtro = ref('todos') // todos | memoria; admin: + semTmdb | desativados | suspeitos | parecidos
const filtros = computed(() => (ehAdmin.value ? FILTROS_ADMIN : FILTROS_DUBLADORES))
// "Parecidos": cada um → o parecido com mais títulos; só calcula com o filtro aberto
// os pares marcados "Não é a mesma pessoa" (indices/naoMesmaPessoa): 1 leitura, só com o filtro aberto
const naoMesma = ref({})
watch(() => ehAdmin.value && filtro.value === 'parecidos', async (aberto) => {
  if (!aberto) return
  const { carregarNaoMesmaPessoa } = await import('@/repositorios/pessoas')
  naoMesma.value = await carregarNaoMesmaPessoa().catch(() => ({}))
})
const parecidos = computed(() => (ehAdmin.value && filtro.value === 'parecidos'
  ? duplicadosParecidos(dubladores.itens, (id) => pessoas.estaDesativada(id), (a, b) => Boolean(naoMesma.value[chaveDoPar(a, b)]))
  : new Map()))

/*
 * "Com voz" / "Sem voz" (admin): quem já tem áudio, pelo índice indices/amostrasVoz (1 leitura, só
 * com o filtro aberto; a função que grava as amostras o mantém). O que você subiu nesta sessão já
 * conta pelo cadastro em memória. No "Sem voz", a linha diz o que o lote "Vozes da Dublagem Wiki"
 * viu neste aparelho: sem amostra na wiki = é com você.
 */
const indiceVozes = ref(null) // { ids, completo, atualizadoEm } | null (não lido) | false (não existe)
const montandoVozes = ref(false)
const filtroDeVoz = computed(() => ehAdmin.value && ['comVoz', 'semVoz'].includes(filtro.value))
watch(filtroDeVoz, async (aberto) => {
  if (!aberto || indiceVozes.value) return
  indiceVozes.value = (await carregarIndiceAmostrasVoz().catch(() => null)) || false
})
async function montarVozes() {
  if (montandoVozes.value) return
  montandoVozes.value = true
  try {
    const r = await montarIndiceAmostrasVoz()
    if (r) indiceVozes.value = r
    ui.avisar(r ? `Lista de vozes montada ✓ (${plural(Object.keys(r.ids).length, 'dublador', 'dubladores')} com amostra · ${r.leituras} leituras)` : 'Não foi possível montar agora')
  } catch (erro) {
    ui.avisar(`Não foi possível montar agora (${erro?.message || erro})`)
  } finally {
    montandoVozes.value = false
  }
}
const tipoDeVozDe = (d) => {
  if (pessoas.complementoDe(d.id)?.amostras?.some(ehAudio)) return 'a'
  return indiceVozes.value?.ids?.[d.id] || null
}
const vistosDaWiki = useLocalStorage('mustwatch:amostras-wiki-vistos', {}) // o lote (AmostrasEmLote.vue)
const linhaDaVoz = (d) => {
  if (tipoDeVozDe(d) === 'y') return 'Só YouTube'
  return vistosDaWiki.value[d.id]?.status === 'sem-amostra' ? 'Sem amostra na wiki' : ''
}
const contagemDeVozes = computed(() => {
  if (!filtroDeVoz.value || !indiceVozes.value) return null
  let com = 0
  for (const d of dubladores.itens) if (!pessoas.estaDesativada(d.id) && tipoDeVozDe(d) === 'a') com++
  return { com, sem: dubladores.itens.filter((d) => !pessoas.estaDesativada(d.id)).length - com }
})

// nome e foto corrigidos à mão (pessoas/) ganham do índice
const nomeDe = (d) => pessoas.complementoDe(d.id)?.nome || d.nome
const fotoDe = (d) => pessoas.fotoFinal(d.id, d.foto)
// a foto em preto e branco: pelo índice ou, de quem está na tela, pelo complemento já lido (marcado há pouco)
const emMemoria = (d) => Boolean(d.falecido) || marcaDeFalecimento(pessoas.complementoDe(d.id)) > 0

/* a ordem: mais títulos (padrão) ou A → Z */
const ordem = ref('titulos')
const ordensAbertas = ref(false)
const infoOrdem = computed(() => ORDENS_DUBLADORES.find((o) => o.id === ordem.value) || ORDENS_DUBLADORES[0])
const opcoesDeOrdem = computed(() => opcoesDeOrdemPorTitulos(ordem.value))
const lista = computed(() => ordenarDubladores(dubladores.itens, ordem.value))
// 6 por linha no computador, como as outras grades (sempre no Padrão)
const { estilo: colunas } = useColunasGrade({ densidadeFixa: () => 'padrao' })
/* busca por personagem: id do dublador → { personagem, titulo } (vazio sem busca) */
const vozesDaBusca = shallowRef(new Map())
/* a linha embaixo do nome: o principal título (no filtro Parecidos, com quem parece; em Suspeitos, o porquê; na busca por personagem, o papel) */
const linhaDe = (d) => {
  if (filtro.value === 'parecidos') return resumoDoParecido(parecidos.value.get(d.id))
  // no filtro Suspeitos, o porquê ("número no nome", "pontuação nas pontas"…: utils/nomeDePessoa.js)
  if (filtro.value === 'suspeitos') return [motivoDoNomeSuspeito(d.nome), d.titulos[0]].filter(Boolean).join(' · ')
  if (filtro.value === 'semVoz') return [linhaDaVoz(d), d.titulos[0]].filter(Boolean).join(' · ')
  return linhaDoPersonagem(vozesDaBusca.value.get(String(d.id))) || d.titulos[0] || ''
}
const listaDubladores = useListaPesquisavel(lista, {
  // o nome do índice, não o do complemento: o texto de busca dos ~8 mil é montado uma vez só (com o
  // complemento, cada página de 48 que carregava as fotos refazia o texto de todos)
  textoDe: (d) => [d.nome, ...d.titulos, ...d.estudios],
  filtro: (d) => apareceNaLista({
    ehAdmin: ehAdmin.value, filtro: filtro.value, desativado: pessoas.estaDesativada(d.id), semTmdb: ehIdLocal(d.id),
    suspeito: filtro.value === 'suspeitos' && nomeSuspeito(d.nome),
    parecido: parecidos.value.has(d.id),
    semObras: !(Number(d.obras) > 0),
    falecido: Boolean(d.falecido),
    temVoz: filtroDeVoz.value && tipoDeVozDe(d) === 'a',
  }),
  incluir: (d) => vozesDaBusca.value.has(String(d.id)),
  prioridade: (d, palavras) => prioridadeNaBusca(d, palavras, vozesDaBusca.value),
  porPagina: 48,
})
watch([filtro, ordem], () => listaDubladores.voltarAoInicio())
// os retratos sobem ao abrir a tela; depois que a pessoa busca, a grade só troca (sem a animação de
// entrada a cada tecla, que fazia a tela inteira piscar como se recarregasse)
const animarEntrada = ref(!listaDubladores.busca.value)
watch(listaDubladores.busca, () => { animarEntrada.value = false })

// a busca por personagem: espera parar de digitar; uma resposta atrasada não troca a mais nova
let rodada = 0
watch(listaDubladores.busca, (texto) => {
  rodada++
  if (String(texto || '').trim().length < 3 && vozesDaBusca.value.size) vozesDaBusca.value = new Map()
})
watchDebounced(listaDubladores.busca, async (texto) => {
  const minha = rodada
  const termo = String(texto || '').trim()
  const papeis = termo.length >= 3 ? await buscarPersonagens(termo).catch(() => []) : []
  if (minha === rodada) vozesDaBusca.value = vozesDosPersonagens(papeis)
}, { debounce: 300, immediate: true })

// filtro, ordem e busca na URL (o link abre igual; o padrão não aparece)
const { lerDaUrl } = useEstadoNaUrl({
  filtro: { valor: filtro, padrao: 'todos', validos: () => filtros.value.map((f) => f.id) },
  ordem: { valor: ordem, padrao: ORDENS_DUBLADORES[0].id, validos: ORDENS_DUBLADORES.map((o) => o.id) },
  q: { valor: listaDubladores.busca, padrao: '', validos: null, espera: 500 },
})
// o filtro de admin na URL só vale depois que a conta carrega
watch(ehAdmin, (admin) => { if (admin) lerDaUrl() })

// complemento (nome/foto) só de quem está na tela
watch(
  () => listaDubladores.visiveis.value.map((d) => d.id),
  (ids) => { if (ids.length) pessoas.carregarVarios(ids) },
  { immediate: true },
)

async function carregar(forcar = false) {
  carregando.value = true
  try {
    // os homônimos desativados: sem eles a lista mostra só um pouco a mais — não derruba a tela
    await Promise.all([dubladores.carregar(forcar), pessoas.carregarDesativadas().catch(() => null)])
  } finally {
    carregando.value = false
  }
}
onMounted(() => carregar())

const abrir = (d) => irPara(router, rotaPessoa(d?.id))

/* Admin: "⋮" de cada cartão abre a folha de ações */
const dubladorMenu = ref(null)
const opcoesMenu = computed(() => {
  const d = dubladorMenu.value
  return opcoesDoDublador(d, {
    semTmdb: Boolean(d) && ehIdLocal(d.id),
    temBiografia: Boolean(d && pessoas.complementoDe(d.id)?.biografia),
    juntarCom: d ? parecidos.value.get(d.id) || null : null,
  })
})
const { escolher: agir, juntarVarios, completando, sincronizando, marcando, excluindo, juntando, juntandoVarios } = useAcoesDublador({ nomeDe, alvoDe: (d) => parecidos.value.get(d.id) })
// "Juntar os de nome igual": só os pares seguros (mesmo nome); os de 1 letra seguem um a um
const seguros = computed(() => (filtro.value === 'parecidos' ? duplicadosDeNomeIgual(dubladores.itens, parecidos.value) : []))
/* "Não é …": o par sai do filtro de vez (e o cartão sai da lista, se não tiver outro parecido) */
async function naoEhAMesma(d) {
  const alvo = d && parecidos.value.get(d.id)
  if (!alvo) return
  const { marcarNaoMesmaPessoa } = await import('@/repositorios/pessoas')
  const ok = await marcarNaoMesmaPessoa(d.id, alvo.id).catch(() => false)
  if (ok) naoMesma.value = { ...naoMesma.value, [chaveDoPar(d.id, alvo.id)]: true }
  ui.avisar(ok ? `${nomeDe(d)} e ${alvo.nome}: pessoas diferentes ✓` : 'Não deu para gravar agora')
}
/*
 * "Subir áudio": o modal de amostras da página da pessoa, aberto aqui (só baixa ao abrir). Lê o
 * cadastro dela antes (1 leitura, ou nenhuma se já veio com a página da grade).
 */
const ModalAmostrasVoz = defineAsyncComponent(() => import('@/components/pessoa/ModalAmostrasVoz.vue'))
const vozAberta = ref(null) // o dublador
async function abrirVoz(d) {
  if (!d) return
  await pessoas.carregar(d.id).catch(() => null)
  vozAberta.value = d
}
const amostrasDaVoz = computed(() => (vozAberta.value ? pessoas.complementoDe(vozAberta.value.id)?.amostras || [] : []))

/* "Comparar" (Parecidos): os dois lado a lado; o cartão abre a comparação em vez da página */
const ModalCompararDubladores = defineAsyncComponent(() => import('@/components/admin/ModalCompararDubladores.vue'))
const comparando = ref(null) // o dublador do cartão
const parDaComparacao = computed(() => (comparando.value ? parecidos.value.get(comparando.value.id) || null : null))
async function decidirComparacao(acao) {
  const d = comparando.value
  if (!d) return
  if (acao === 'nao-mesma') await naoEhAMesma(d)
  else await agir('juntar', d)
  comparando.value = null
}

const escolher = (acao) => {
  if (acao === 'comparar') { comparando.value = dubladorMenu.value; return }
  if (acao === 'nao-mesma') return naoEhAMesma(dubladorMenu.value)
  if (acao === 'voz') return abrirVoz(dubladorMenu.value)
  return agir(acao, dubladorMenu.value)
}
</script>

<template>
  <TopoPagina titulo="Dubladores" :resumo="plural(listaDubladores.filtrados.value.length, 'voz', 'vozes')" descricao="As vozes da dublagem brasileira: os personagens que fizeram e os filmes e séries de cada uma.">
    <template #direita>
      <!-- no celular, os filtros rolam de lado (assets/components/_chip.scss → .chips-rolagem) -->
      <div class="filtros-dubladores chips-rolagem">
        <button
          v-for="f in filtros"
          :key="f.id"
          class="chip claro"
          :class="{ ativo: filtro === f.id }"
          type="button"
          :aria-pressed="filtro === f.id"
          @click="filtro = f.id"
        >{{ f.rotulo }}</button>
      </div>
    </template>
  </TopoPagina>

  <BarraFiltros>
    <BuscaLista v-model="listaDubladores.busca.value" class="busca" :aproximado="listaDubladores.aproximado.value" placeholder="Buscar dublador, título ou estúdio" rotulo="Buscar dubladores" />
    <template #direita>
      <BotaoAtualizar v-if="conta.acesso" :carregando="carregando" @atualizar="carregar(true)" />
      <BotaoOrdenar :atual="infoOrdem.rotulo" :ativo="ordem !== ORDENS_DUBLADORES[0].id" @click="ordensAbertas = true" />
    </template>
  </BarraFiltros>

  <div class="dubladores">
    <div v-if="ehAdmin && filtro === 'parecidos' && (seguros.length || juntandoVarios)" class="d-flex flex-wrap align-center gap-sx m-b-default">
      <button class="btn-principal pequeno" type="button" :disabled="Boolean(juntandoVarios)" @click="juntarVarios(seguros)">
        {{ juntandoVarios ? `Juntando… faltam ${juntandoVarios}` : `Juntar os de nome igual (${seguros.length})` }}
      </button>
      <small class="txt-color-muted">Os de uma letra de diferença (e "Gaby" × "Gabriela") ficam para conferir um a um, pelo "⋮": "Juntar" ou "Não é…".</small>
    </div>

    <!-- "Consertar nomes": o plano de cada nome errado, antes de gravar (components/admin/ModalConsertarNomes.vue) -->
    <div v-if="ehAdmin && filtro === 'suspeitos'" class="d-flex flex-wrap align-center gap-sx m-b-default">
      <button class="btn-principal pequeno" type="button" @click="consertandoNomes = true">Consertar nomes…</button>
      <small class="txt-color-muted">Mostra o que vai acontecer com cada um (apagar, juntar, renomear) antes de gravar.</small>
    </div>
    <ModalConsertarNomes v-if="ehAdmin" :aberto="consertandoNomes" @fechar="consertandoNomes = false" />

    <!-- "Limpar sem obras": confere cada um (obras, vozes adicionais, direção/tradução) antes de apagar (components/admin/ModalLimparSemObras.vue) -->
    <div v-if="ehAdmin && filtro === 'semObras'" class="d-flex flex-wrap align-center gap-sx m-b-default">
      <button class="btn-principal pequeno" type="button" @click="limpandoSemObras = true">Limpar sem obras…</button>
      <small class="txt-color-muted">Confere cada cadastro antes; só os que não têm obra, voz adicional nem crédito de direção/tradução podem sair.</small>
    </div>
    <ModalLimparSemObras v-if="ehAdmin" :aberto="limpandoSemObras" @fechar="limpandoSemObras = false" />

    <div v-if="filtroDeVoz" class="d-flex flex-wrap align-center gap-sx m-b-default">
      <template v-if="indiceVozes === null"><Carregando em-linha texto="Carregando a lista de vozes…" /></template>
      <template v-else-if="indiceVozes === false">
        <button class="btn-principal pequeno" type="button" :disabled="montandoVozes" @click="montarVozes">{{ montandoVozes ? 'Montando…' : 'Montar a lista de vozes' }}</button>
        <small class="txt-color-muted">Uma vez só: lê só quem já tem amostra. Depois, cada áudio salvo atualiza a lista sozinho.</small>
      </template>
      <template v-else>
        <small v-if="contagemDeVozes" class="txt-color-muted">{{ contagemDeVozes.com }} com voz · {{ contagemDeVozes.sem }} sem voz<template v-if="filtro === 'semVoz'"> · os de mais títulos primeiro</template></small>
        <button class="link-recontar" type="button" :disabled="montandoVozes" title="Lê de novo quem tem amostra (só esses)" @click="montarVozes">{{ montandoVozes ? 'Recontando…' : 'Recontar' }}</button>
      </template>
    </div>

    <!-- primeira carga: esqueleto no formato dos retratos -->
    <div v-if="carregando && !lista.length" class="grade-colunas" :style="colunas" aria-busy="true">
      <div v-for="n in 12" :key="n" class="d-grid gap-sx">
        <div class="esqueleto esq-foto radius-default"></div>
        <div class="esqueleto esq-texto"></div>
      </div>
    </div>

    <ul v-else-if="listaDubladores.visiveis.value.length" class="grade-colunas m-0 p-0" :class="{ entrada: animarEntrada }" :style="colunas">
      <li v-for="d in listaDubladores.visiveis.value" :key="d.id" class="voz">
        <RetratoVoz
          :nome="nomeDe(d)"
          :foto="fotoDe(d) || ''"
          :total="d.obras"
          :selo="ehAdmin && pessoas.estaDesativada(d.id) ? 'Desativado' : null"
          :em-memoria="emMemoria(d)"
          :resumo="linhaDe(d)"
          :title="filtro === 'parecidos' && ehAdmin ? `Comparar ${nomeDe(d)} com o parecido` : `Ver a página de ${nomeDe(d)}`"
          @click="filtro === 'parecidos' && ehAdmin && parecidos.has(d.id) ? (comparando = d) : abrir(d)"
        />
        <!-- fora do retrato (que é um botão): botão dentro de botão não vale -->
        <BotaoMaisAcoes
          v-if="ehAdmin"
          class="acoes"
          compacto
          :ocupado="excluindo === d.id || sincronizando === d.id || marcando === d.id || completando === d.id || juntando === d.id"
          :rotulo="`Opções de ${nomeDe(d)}`"
          @click="dubladorMenu = d"
        />
      </li>
    </ul>

    <p v-else class="vazio">
      {{ !lista.length ? 'Nenhum dublador cadastrado ainda.'
        : filtro === 'memoria' && !listaDubladores.busca.value.trim() ? 'Ninguém em memória por aqui ainda.'
        : 'Nenhum dublador encontrado para essa busca.' }}
    </p>

    <ModalAcoes
      :aberto="Boolean(dubladorMenu)"
      :titulo="dubladorMenu ? nomeDe(dubladorMenu) : ''"
      :subtitulo="dubladorMenu ? resumo(dubladorMenu) : ''"
      :opcoes="opcoesMenu"
      @escolher="escolher"
      @fechar="dubladorMenu = null"
    />
    <ModalAmostrasVoz
      v-if="vozAberta"
      :aberto="Boolean(vozAberta)"
      :pessoa-id="vozAberta.id"
      :nome="nomeDe(vozAberta)"
      :amostras="amostrasDaVoz"
      pode-adicionar
      pode-tirar
      @fechar="vozAberta = null"
    />
    <ModalCompararDubladores
      v-if="comparando && parDaComparacao"
      :aberto="true"
      :a="{ ...comparando, nome: nomeDe(comparando) }"
      :b="parDaComparacao"
      :ocupado="Boolean(juntando)"
      @juntar="decidirComparacao('juntar')"
      @nao-mesma="decidirComparacao('nao-mesma')"
      @fechar="comparando = null"
    />
    <ModalAcoes :aberto="ordensAbertas" titulo="Ordenar" subtitulo="Dubladores" :opcoes="opcoesDeOrdem" @escolher="ordem = $event" @fechar="ordensAbertas = false" />

    <div v-if="listaDubladores.restantes.value > 0" class="mais d-flex justify-center">
      <BotaoCarregarMais automatico :restantes="listaDubladores.restantes.value" @carregar="listaDubladores.carregarMais()" />
    </div>
  </div>
</template>

<style scoped>
.dubladores { width: min(var(--largura-conteudo), calc(100% - 2 * var(--margem-lateral))); margin: 0 auto 48px; }
.link-recontar { padding: 0; border: 0; background: none; color: var(--gold); font: inherit; font-size: 0.8125rem; font-weight: 700; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
.voz { position: relative; min-width: 0; list-style: none; }
.entrada .voz { animation: subir 0.25s ease both; }
/* o "⋮" do admin no canto da foto (o "N títulos" fica no outro canto) */
.acoes {
  position: absolute; top: 8px; right: 8px;
  /* o vidro escuro do "×" das Vozes que você segue: aparece sobre foto clara ou escura */
  border: 1px solid rgba(var(--cream-rgb), 0.16); background: rgba(var(--ink-rgb), 0.72); color: var(--cream);
  backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px);
}
.acoes:hover { background: rgba(var(--ink-rgb), 0.9); border-color: rgba(var(--gold-rgb), 0.5); }
.busca { width: min(400px, 100%); }
.busca :deep(.busca-lista) { margin: 0; }
.esq-foto { aspect-ratio: 3 / 4; }
.esq-texto { height: 14px; width: 70%; border-radius: var(--raio-sx); }
.mais { margin-top: 24px; }
.vazio { padding-top: 32px; color: var(--muted); text-align: center; }
</style>
