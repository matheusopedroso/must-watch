<script setup>
/*
 * O conteúdo da página da pessoa, numa rolagem só (sem abas, como o Perfil): a ficha e os links
 * (no celular e no tablet; no computador a ficha vai no cartão do topo), e as faixas — Títulos
 * dublados (os mais recentes primeiro), Quem mais dublou, Conhecido por, os estúdios, Vozes no
 * Brasil, Direção de dublagem e Tradução —, cada uma com um limite e "Ver tudo (N)", que leva à lista
 * completa com rolagem infinita (TrabalhosPessoaView). No fim, "Outros trabalhos": as categorias do
 * TMDB que não têm faixa (Produção, Roteiro…), também para a lista completa.
 * Tudo sai do que a página já carregou — nenhuma consulta a mais. As regras ficam em
 * utils/detalhesPessoa.js; os modais são da página, aqui só se avisa o que abrir.
 * A biografia fica no topo (components/pessoa/BiografiaPessoa.vue).
 */
import { useRankingPopular } from '@/composables/useRankingPopular'
import EstadoVazio from '@/components/EstadoVazio.vue'
import '@/assets/components/_ficha-tecnica.scss' // só nas telas que usam (fora do CSS da primeira abertura)
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { rotaEstudio } from '@/utils/rotasPessoa'
import { slugEstudio } from '@/utils/nomeEstudio'
import { conhecidoPor, dublagensRecentes, estudiosFrequentes, fichaDaPessoa, personagensDoTitulo } from '@/utils/detalhesPessoa'
import { comDestaques, fotoDoCard, personagensDoDublador, rotaPersonagem } from '@/utils/personagensDaObra'
import { comVozOriginal } from '@/utils/vozOriginal'
import { useRouter } from 'vue-router'
import { redesDoPerfil } from '@/utils/perfilDublagem'
import { plural } from '@/utils/midia'
import CabecalhoSecao from '@/components/CabecalhoSecao.vue'
import TrilhoComSetas from '@/components/TrilhoComSetas.vue'
import RetratoVoz from './RetratoVoz.vue'
import IconeApp from '@/components/IconeApp.vue'
import FaixaObrasPessoa from './FaixaObrasPessoa.vue'
import FaixaTitulos from '@/components/FaixaTitulos.vue'

const props = defineProps({
  pessoa: { type: Object, required: true },
  ehDiretor: { type: Boolean, default: false },
  dublagens: { type: Array, default: () => [] },      // o que a pessoa dublou (entradas soltas)
  titulos: { type: Array, default: () => [] },        // as mesmas, por obra (useDublagemDaPessoa)
  atoresDublados: { type: Array, default: () => [] }, // as mesmas, por ator
  vozes: { type: Array, default: () => [] },          // quem já dublou esta pessoa
  direcaoDublagem: { type: Array, default: () => [] }, // obras em que dirigiu a dublagem (indices/creditosFicha)
  traducao: { type: Array, default: () => [] },        // obras em que traduziu
  links: { type: Object, default: () => ({}) },        // { instagram, x, imdb, wikipedia } do Wikidata (+ as redes do perfilDublagem)
  // no computador a ficha vai no cartão ao lado do topo (PessoaView): aqui ela some, para não repetir
  semFicha: { type: Boolean, default: false },
  // o perfil profissional da Dublagem Wiki (utils/perfilDublagem.js): uma linha da ficha que abre o modal
  perfilDublagem: { type: Object, default: null },
  vozOficial: { type: Array, default: () => [] }, // "Voz oficial de" (utils/vozOficial.js)
  buscarPerfil: { type: Boolean, default: false }, // admin, sem perfil: a linha que busca na Dublagem Wiki
  fichaCarregando: { type: Boolean, default: false }, // ainda chegam linhas (dublagem): esqueleto no fim da ficha
  // as dublagens ainda não chegaram: no lugar das faixas, uma faixa carregando — senão o "Conhecido
  // por" aparecia primeiro e era empurrado para baixo quando "Títulos dublados" chegava
  carregandoDublagem: { type: Boolean, default: false },
  categorias: { type: Array, default: () => [] }, // as de utils/pessoa.js → abasDaPessoa, com o total
  // os personagens em destaque, escolhidos à mão (dubladores/{id}.personagensDestaque); o admin ordena
  destaques: { type: Array, default: () => [] },
  podeOrdenar: { type: Boolean, default: false },
})

/* "Na internet": só os sites conhecidos, na ordem abaixo (o endereço já foi conferido ao salvar) */
const SITES = [
  { id: 'instagram', rotulo: 'Instagram' },
  { id: 'x', rotulo: 'X (Twitter)' },
  { id: 'imdb', rotulo: 'IMDb' },
  { id: 'wikipedia', rotulo: 'Wikipédia' },
]
/*
 * Depois da Wikipédia, as redes do perfil profissional (Dublagem Wiki: Instagram, YouTube, TikTok…,
 * utils/perfilDublagem.js) — a que o Wikidata já trouxe (Instagram, X) não se repete.
 */
const linksDaPessoa = computed(() => {
  const doWikidata = SITES.filter((s) => typeof props.links?.[s.id] === 'string').map((s) => ({ ...s, url: props.links[s.id] }))
  const ja = new Set(doWikidata.map((l) => l.id))
  return [...doWikidata, ...redesDoPerfil(props.perfilDublagem).filter((r) => !ja.has(r.id))]
})
const emit = defineEmits(['abrir-voz', 'ver-tudo', 'acao', 'ordenar-personagens'])

const LIMITE_VOZES = 20 // num trilho, como as faixas de títulos
const LIMITE_FAIXA = 20
// o total de uma categoria (0 = a pessoa não tem): é o que o "Ver tudo (N)" mostra
const totalDe = (id) => props.categorias.find((c) => c.id === id)?.total || 0

const ficha = computed(() => (props.semFicha ? [] : fichaDaPessoa({
  pessoa: props.pessoa, creditos: props.pessoa.creditos, dublagens: props.dublagens, titulos: props.titulos || [], totalTitulos: props.titulos?.length || 0,
  direcaoDublagem: props.direcaoDublagem, traducao: props.traducao,
  perfilDublagem: props.perfilDublagem, buscarPerfil: props.buscarPerfil, vozOficial: props.vozOficial,
})))
const estudios = computed(() => estudiosFrequentes(props.dublagens).map((e) => ({ ...e, id: slugEstudio(e.nome) })))
// Títulos dublados: os mais recentes primeiro (era a faixa "Lançamentos mais recentes")
// os títulos com o rosto dos personagens entram na faixa mesmo antigos (até 4, depois dos 4 mais novos)
const recentes = computed(() => dublagensRecentes(props.titulos, LIMITE_FAIXA, { destaque: (t) => personagensDoTitulo(t, 1).length > 0 }))
// "Conhecido por" leva à categoria principal: Atuação (Direção, para diretor)
const principal = computed(() => (props.ehDiretor ? 'direcao' : 'atuacao'))
const conhecidasCompleto = computed(() => conhecidoPor(props.pessoa.creditos, { ehDiretor: props.ehDiretor, limite: LIMITE_FAIXA }))
// direção e tradução das dublagens: "Delart · 2011" embaixo do cartão
const infoFicha = (o) => [o.estudio, o.ano].filter(Boolean).join(' · ')
/* as categorias que não têm faixa própria (Produção, Roteiro, Direção para ator…) */
const COM_FAIXA = new Set(['titulos', 'dublados', 'dubladores', 'dirDublagem', 'traducao'])
// "Personagens" só tem faixa quando ela aparece (abaixo); sem ela, fica nos chips de "Outros trabalhos"
const outrasCategorias = computed(() => props.categorias.filter((c) => !COM_FAIXA.has(c.id) && c.id !== principal.value
  && !(c.id === 'personagens' && mostrarPersonagens.value)))

/*
 * Personagens: os que ele dublou, com o rosto (a foto da ficha da wiki; sem ela, a do ator original).
 * A faixa só aparece com 3 ou mais fotos de personagem: sem elas, seriam rostos de atores, o mesmo
 * de "Quem mais dublou". A lista completa fica no "Ver tudo" (aba Personagens). Sem leitura.
 */
const router = useRouter()
const rankingPopular = useRankingPopular() // os títulos mais populares primeiro (utils/popularidade.js)
// mais os de voz original em obra brasileira (Quindim, Rei Caxi: utils/vozOriginal.js), dos créditos do TMDB
const personagens = computed(() => comDestaques(personagensDoDublador(comVozOriginal(props.titulos, props.pessoa), rankingPopular.value), props.destaques))
const mostrarPersonagens = computed(() => personagens.value.filter((p) => p.imagem).length >= 3)
const abrirPersonagem = (p) => { const r = rotaPersonagem(p.obra, p.nomeNaObra); if (r) router.push(r) }
// linha de baixo do cartão: o personagem, como na faixa "Com a voz de…" da Início
const infoConhecida = (o) => o.personagem || o.ano || ''
const infoRecente = (t) => (t.atores?.[0]?.personagem ? `Voz de ${t.atores[0].personagem}` : (t.vozesAdicionais && !t.atores?.length ? 'Vozes adicionais' : t.ano || ''))

/* os dois blocos de pessoas: quem ela mais dublou e quem mais a dublou (os 4 primeiros) */
const blocosVozes = computed(() => [
  { id: 'dublados', titulo: 'Quem mais dublou', icone: 'pessoa', grupos: props.atoresDublados, todos: plural(props.atoresDublados.length, 'ator', 'atores') },
  { id: 'dubladores', titulo: 'Vozes no Brasil', icone: 'microfone', grupos: props.vozes, todos: plural(props.vozes.length, 'dublador', 'dubladores') },
].filter((b) => b.grupos.length))

const vazia = computed(() => !props.fichaCarregando && !props.carregandoDublagem && !ficha.value.length && !conhecidasCompleto.value.length
  && !props.dublagens.length && !props.vozes.length && !props.titulos.length)
</script>

<template>
  <section class="painel conteudo-pessoa">
    <div v-if="ficha.length || linksDaPessoa.length || (fichaCarregando && !semFicha)" class="sobre-pessoa">

      <dl v-if="ficha.length || (fichaCarregando && !semFicha)" class="ficha-tecnica" :aria-busy="fichaCarregando">
        <div v-for="item in ficha" :key="item.rotulo">
          <dt>{{ item.rotulo }}</dt>
          <dd v-if="item.acao">
            <button type="button" class="ficha-acao d-inline-flex align-center gap-sx" @click="emit('acao', item.acao)">
              {{ item.valor }} <IconeApp nome="seta-direita-curta" class="icon-sx" />
            </button>
          </dd>
          <dd v-else>{{ item.valor }}</dd>
        </div>
        <template v-if="fichaCarregando">
          <div v-for="n in 2" :key="`esqueleto-${n}`" aria-hidden="true">
            <dt class="esqueleto esqueleto-rotulo radius-sx"></dt>
            <dd class="esqueleto esqueleto-valor radius-sx"></dd>
          </div>
        </template>
      </dl>

      <div v-if="linksDaPessoa.length" class="d-grid gap-sx m-t-default">
        <div class="section-kicker">Na internet</div>
        <div class="d-flex flex-wrap gap-sx">
          <a
            v-for="l in linksDaPessoa"
            :key="l.id"
            class="chip d-flex align-center gap-sx"
            :href="l.url"
            target="_blank"
            rel="noopener nofollow"
          >
            {{ l.rotulo }}
            <IconeApp nome="externo" class="icone-link icon-sx" />
          </a>
        </div>
      </div>
    </div>

    <!-- as dublagens ainda não chegaram: a faixa carregando no lugar (a ordem só é conhecida depois) -->
    <FaixaTitulos v-if="carregandoDublagem" id="pessoa-carregando" class="bloco-pessoa" carregando />

    <!-- as faixas usam o cabeçalho das seções da Início (ícone redondo + título) -->
    <template v-else>
    <FaixaObrasPessoa
      id="pessoa-titulos"
      titulo="Títulos dublados"
      icone="microfone"
      :obras="recentes"
      :info="infoRecente"
      :personagens="personagensDoTitulo"
      :total="totalDe('titulos')"
      @ver-tudo="emit('ver-tudo', 'titulos')"
    />

    <!-- os personagens que ele dublou, com o rosto; tocar abre a página do personagem -->
    <section v-if="mostrarPersonagens" class="bloco-pessoa" aria-labelledby="pessoa-personagens-titulo">
      <CabecalhoSecao id="pessoa-personagens" titulo="Personagens" :setas="false">
        <template #icone><span class="cabecalho-secao-icone" aria-hidden="true"><IconeApp nome="pessoa" /></span></template>
        <template #acao>
          <button v-if="podeOrdenar" class="cabecalho-secao-link" type="button" @click="emit('ordenar-personagens', personagens)">Ordenar</button>
          <button class="cabecalho-secao-link" type="button" @click="emit('ver-tudo', 'personagens')">Ver tudo ({{ personagens.length }})</button>
        </template>
      </CabecalhoSecao>
      <TrilhoComSetas como-faixa rotulo="Personagens">
        <RetratoVoz
          v-for="p in personagens.slice(0, LIMITE_VOZES)"
          :key="p.chave"
          :title="`${p.nome} em ${p.obras.map((o) => o.titulo).join(', ')}`"
          :nome="p.nome"
          :foto="fotoDoCard(p)"
          :selo="p.vozOriginal ? 'Voz original' : ''"
          :resumo="p.obras.length > 1 ? `${p.obra.titulo} +${p.obras.length - 1}` : p.obra.titulo"
          @click="abrirPersonagem(p)"
        />
      </TrilhoComSetas>
    </section>

    <section v-for="bloco in blocosVozes.filter((b) => b.id === 'dublados')" :key="bloco.id" class="bloco-pessoa" :aria-labelledby="`pessoa-${bloco.id}-titulo`">
      <CabecalhoSecao :id="`pessoa-${bloco.id}`" :titulo="bloco.titulo" :setas="false">
        <template #icone><span class="cabecalho-secao-icone" aria-hidden="true"><IconeApp :nome="bloco.icone" /></span></template>
        <template #acao>
          <button class="cabecalho-secao-link" type="button" @click="emit('ver-tudo', bloco.id)">Ver tudo ({{ bloco.grupos.length }})</button>
        </template>
      </CabecalhoSecao>
      <!-- retratos em pé, com quantas vezes no canto; tocar abre as obras (o modal da página) -->
      <TrilhoComSetas como-faixa :rotulo="bloco.titulo">
        <RetratoVoz
          v-for="v in bloco.grupos.slice(0, LIMITE_VOZES)"
          :key="v.chave"
          :title="`Ver as dublagens de ${v.nome}`"
          :nome="v.nome"
          :foto="v.foto || ''"
          :total="v.obras.length"
          :resumo="v.obras[0]?.titulo || ''"
          @click="emit('abrir-voz', v)"
        />
      </TrilhoComSetas>
    </section>

    <FaixaObrasPessoa
      id="pessoa-conhecido"
      titulo="Conhecido por"
      icone="estrela"
      :obras="conhecidasCompleto"
      :info="infoConhecida"
      :total="totalDe(principal)"
      @ver-tudo="emit('ver-tudo', principal)"
    />

    <!-- estúdios: cada um leva à página do estúdio -->
    <section v-if="estudios.length" class="bloco-pessoa" aria-labelledby="pessoa-estudios-titulo">
      <CabecalhoSecao id="pessoa-estudios" titulo="Estúdios onde mais dublou" :setas="false">
        <template #icone><span class="cabecalho-secao-icone" aria-hidden="true"><IconeApp nome="estudio" /></span></template>
      </CabecalhoSecao>
      <div class="d-flex flex-wrap gap-sx">
        <component
          :is="rotaEstudio(e.id) ? RouterLink : 'span'"
          v-for="e in estudios"
          :key="e.nome"
          class="chip estudio-chip d-flex align-center gap-sx"
          :to="rotaEstudio(e.id)"
          :title="`${plural(e.total, 'título', 'títulos')} em ${e.nome}`"
        >
          {{ e.nome }}<span class="estudio-total">{{ e.total }}</span>
        </component>
      </div>
    </section>

    <section v-for="bloco in blocosVozes.filter((b) => b.id === 'dubladores')" :key="bloco.id" class="bloco-pessoa" :aria-labelledby="`pessoa-${bloco.id}-titulo`">
      <CabecalhoSecao :id="`pessoa-${bloco.id}`" :titulo="bloco.titulo" :setas="false">
        <template #icone><span class="cabecalho-secao-icone" aria-hidden="true"><IconeApp :nome="bloco.icone" /></span></template>
        <template #acao>
          <button class="cabecalho-secao-link" type="button" @click="emit('ver-tudo', bloco.id)">Ver tudo ({{ bloco.grupos.length }})</button>
        </template>
      </CabecalhoSecao>
      <!-- retratos em pé, com quantas vezes no canto; tocar abre as obras (o modal da página) -->
      <TrilhoComSetas como-faixa :rotulo="bloco.titulo">
        <RetratoVoz
          v-for="v in bloco.grupos.slice(0, LIMITE_VOZES)"
          :key="v.chave"
          :title="`Ver as dublagens de ${v.nome}`"
          :nome="v.nome"
          :foto="v.foto || ''"
          :total="v.obras.length"
          :resumo="v.obras[0]?.titulo || ''"
          @click="emit('abrir-voz', v)"
        />
      </TrilhoComSetas>
    </section>

    <FaixaObrasPessoa
      id="pessoa-dir-dublagem"
      titulo="Direção de dublagem"
      icone="microfone"
      :obras="direcaoDublagem"
      :info="infoFicha"
      :total="direcaoDublagem.length"
      @ver-tudo="emit('ver-tudo', 'dirDublagem')"
    />
    <FaixaObrasPessoa
      id="pessoa-traducao"
      titulo="Tradução"
      icone="editar"
      :obras="traducao"
      :info="infoFicha"
      :total="traducao.length"
      @ver-tudo="emit('ver-tudo', 'traducao')"
    />

    <!-- as categorias do TMDB sem faixa própria: direto para a lista completa -->
    <section v-if="outrasCategorias.length" class="bloco-pessoa" aria-labelledby="pessoa-outros-titulo">
      <CabecalhoSecao id="pessoa-outros" titulo="Outros trabalhos" :setas="false">
        <template #icone><span class="cabecalho-secao-icone" aria-hidden="true"><IconeApp nome="tela" /></span></template>
      </CabecalhoSecao>
      <div class="d-flex flex-wrap gap-sx">
        <button v-for="c in outrasCategorias" :key="c.id" class="chip d-flex align-center gap-sx" type="button" @click="emit('ver-tudo', c.id)">
          {{ c.rotulo }}<span class="estudio-total">{{ c.total }}</span>
        </button>
      </div>
    </section>
    </template>

    <EstadoVazio v-if="vazia" compacto><template #texto>Ainda não há detalhes sobre {{ pessoa.nome }}.</template></EstadoVazio>
  </section>
</template>

<style scoped>
.conteudo-pessoa { animation: subir 0.25s ease both; }
/* a ficha abre a aba (a biografia foi para o topo): sem a linha e o respiro de cima */
.ficha-tecnica:first-child { margin-top: 0; padding-top: 0; border-top: 0; }
.sobre-pessoa .ficha-tecnica { max-width: 720px; }

.estudio-chip { color: var(--cream); text-decoration: none; }
.estudio-chip:hover { color: var(--gold); border-color: rgba(var(--gold-rgb), 0.42); }
.estudio-total { color: var(--muted); font-size: var(--texto-min); font-weight: 800; }
</style>
