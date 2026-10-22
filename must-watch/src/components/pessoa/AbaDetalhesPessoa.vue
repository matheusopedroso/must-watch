<script setup>
/*
 * Aba Detalhes da página de pessoa (a outra é Trabalhos): a biografia inteira, a ficha (área,
 * carreira, números da dublagem), os estúdios onde mais dublou, "Conhecido por", os lançamentos
 * mais novos com a voz dela, quem ela mais dublou e quem a dubla no Brasil. "Na internet": os
 * links que vieram do Wikidata (Instagram, X, IMDb, Wikipédia; utils/origemPessoa.js).
 * Tudo sai do que a página já carregou — nenhuma consulta a mais. As regras ficam em
 * utils/detalhesPessoa.js; os modais são da página, aqui só se avisa o que abrir.
 */
import { WIKI_BASE, WIKI_NOME } from '@/utils/fontes'
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { rotaEstudio } from '@/utils/rotasPessoa'
import { slugEstudio } from '@/services/firebase/estudios'
import { conhecidoPor, dublagensRecentes, estudiosFrequentes, fichaDaPessoa, resumoDasObras } from '@/utils/detalhesPessoa'
import { plural } from '@/utils/midia'
import CabecalhoSecao from '@/components/CabecalhoSecao.vue'
import CartaoVoz from '@/components/CartaoVoz.vue'
import IconeApp from '@/components/IconeApp.vue'
import FaixaObrasPessoa from './FaixaObrasPessoa.vue'

const props = defineProps({
  pessoa: { type: Object, required: true },
  ehDiretor: { type: Boolean, default: false },
  dublagens: { type: Array, default: () => [] },      // o que a pessoa dublou (entradas soltas)
  titulos: { type: Array, default: () => [] },        // as mesmas, por obra (useDublagemDaPessoa)
  atoresDublados: { type: Array, default: () => [] }, // as mesmas, por ator
  vozes: { type: Array, default: () => [] },          // quem já dublou esta pessoa
  direcaoDublagem: { type: Array, default: () => [] }, // obras em que dirigiu a dublagem (indices/creditosFicha)
  traducao: { type: Array, default: () => [] },        // obras em que traduziu
  links: { type: Object, default: () => ({}) },        // { instagram, x, imdb, wikipedia } do Wikidata
})

/* "Na internet": só os sites conhecidos, na ordem abaixo (o endereço já foi conferido ao salvar) */
const SITES = [
  { id: 'instagram', rotulo: 'Instagram' },
  { id: 'x', rotulo: 'X (Twitter)' },
  { id: 'imdb', rotulo: 'IMDb' },
  { id: 'wikipedia', rotulo: 'Wikipédia' },
]
const linksDaPessoa = computed(() => SITES.filter((s) => typeof props.links?.[s.id] === 'string').map((s) => ({ ...s, url: props.links[s.id] })))
const emit = defineEmits(['abrir-voz', 'ver-trabalhos'])

const LIMITE_VOZES = 4

/* biografia longa: recolhida em algumas linhas, abre ali mesmo */
const biografiaAberta = ref(false)
const biografiaLonga = computed(() => (props.pessoa.biografia?.length || 0) > 600)

const ficha = computed(() => fichaDaPessoa({
  pessoa: props.pessoa, creditos: props.pessoa.creditos, dublagens: props.dublagens,
  direcaoDublagem: props.direcaoDublagem, traducao: props.traducao,
}))
const estudios = computed(() => estudiosFrequentes(props.dublagens).map((e) => ({ ...e, id: slugEstudio(e.nome) })))
const conhecidas = computed(() => conhecidoPor(props.pessoa.creditos, { ehDiretor: props.ehDiretor }))
// a biografia veio da Wikipédia ou da Dublagem Wiki: o crédito, com a busca pelo nome na fonte
const creditoBiografia = computed(() => {
  const nome = encodeURIComponent(props.pessoa.nome || '')
  if (props.pessoa.origemBiografia === 'wikipedia') return { nome: 'Wikipédia', url: `https://pt.wikipedia.org/w/index.php?search=${nome}` }
  if (props.pessoa.origemBiografia === 'wiki') return { nome: WIKI_NOME, url: `${WIKI_BASE}/wiki/Special:Search?query=${nome}` }
  return null
})
const recentes = computed(() => dublagensRecentes(props.titulos))
// linha de baixo do cartão: o personagem, como na faixa "Com a voz de…" da Início
const infoConhecida = (o) => o.personagem || o.ano || ''
const infoRecente = (t) => (t.atores?.[0]?.personagem ? `Voz de ${t.atores[0].personagem}` : t.ano || '')

/* os dois blocos de pessoas: quem ela mais dublou e quem mais a dublou (os 4 primeiros) */
const blocosVozes = computed(() => [
  { id: 'dublados', titulo: 'Quem mais dublou', icone: 'pessoa', grupos: props.atoresDublados, todos: plural(props.atoresDublados.length, 'ator', 'atores') },
  { id: 'dubladores', titulo: 'Vozes no Brasil', icone: 'microfone', grupos: props.vozes, todos: plural(props.vozes.length, 'dublador', 'dubladores') },
].filter((b) => b.grupos.length))

const vazia = computed(() => !props.pessoa.biografia && !ficha.value.length && !conhecidas.value.length
  && !props.dublagens.length && !props.vozes.length)
</script>

<template>
  <section class="painel detalhes-pessoa">
    <div v-if="pessoa.biografia || ficha.length || linksDaPessoa.length" class="sobre-pessoa">
      <template v-if="pessoa.biografia">
        <div class="section-kicker">Biografia</div>
        <p class="biografia" :class="{ recolhida: biografiaLonga && !biografiaAberta }">{{ pessoa.biografia }}</p>
        <button
          v-if="biografiaLonga"
          class="biografia-ler-mais alvo-toque-texto m-t-sx"
          type="button"
          :aria-expanded="biografiaAberta"
          @click="biografiaAberta = !biografiaAberta"
        >
          {{ biografiaAberta ? 'Mostrar menos' : 'Ler mais' }}
        </button>
        <!-- texto de fonte aberta (CC BY-SA): o crédito vai junto -->
        <p v-if="creditoBiografia" class="credito-biografia txt-color-muted m-t-sx">
          Biografia: <a class="alvo-toque-texto" :href="creditoBiografia.url" target="_blank" rel="noopener">{{ creditoBiografia.nome }}</a> (CC BY-SA)
        </p>
      </template>

      <dl v-if="ficha.length" class="ficha-tecnica">
        <div v-for="item in ficha" :key="item.rotulo">
          <dt>{{ item.rotulo }}</dt>
          <dd>{{ item.valor }}</dd>
        </div>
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
            <IconeApp nome="externo" class="icone-link" />
          </a>
        </div>
      </div>
    </div>

    <!-- os blocos usam o cabeçalho das seções da Início (ícone redondo + título), como as faixas -->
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

    <FaixaObrasPessoa id="pessoa-conhecido" titulo="Conhecido por" icone="estrela" :obras="conhecidas" :info="infoConhecida" />
    <FaixaObrasPessoa id="pessoa-recentes" titulo="Lançamentos mais recentes" icone="tela" :obras="recentes" :info="infoRecente" />

    <section v-for="bloco in blocosVozes" :key="bloco.id" class="bloco-pessoa" :aria-labelledby="`pessoa-${bloco.id}-titulo`">
      <CabecalhoSecao :id="`pessoa-${bloco.id}`" :titulo="bloco.titulo" :setas="false">
        <template #icone><span class="cabecalho-secao-icone" aria-hidden="true"><IconeApp :nome="bloco.icone" /></span></template>
        <template v-if="bloco.grupos.length > LIMITE_VOZES" #acao>
          <button class="ver-todos" type="button" @click="emit('ver-trabalhos', bloco.id)">Ver {{ bloco.todos }}</button>
        </template>
      </CabecalhoSecao>
      <div class="grade-vozes d-grid gap-sx">
        <CartaoVoz
          v-for="v in bloco.grupos.slice(0, LIMITE_VOZES)"
          :key="v.chave"
          :title="`Ver as dublagens de ${v.nome}`"
          :nome="v.nome"
          :detalhe="plural(v.obras.length, 'título', 'títulos')"
          :resumo="resumoDasObras(v)"
          :foto="v.foto"
          @click="emit('abrir-voz', v)"
        />
      </div>
    </section>

    <p v-if="vazia" class="vazio">Ainda não há detalhes sobre {{ pessoa.nome }}.</p>
  </section>
</template>

<style scoped>
.icone-link { width: 14px; height: 14px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.detalhes-pessoa { animation: subir 0.25s ease both; }
.biografia {
  margin: 0; max-width: 72ch; color: rgba(246, 239, 221, 0.82); font-size: 15px; line-height: 1.75; white-space: pre-line;
}
.biografia.recolhida { display: -webkit-box; -webkit-line-clamp: 8; -webkit-box-orient: vertical; overflow: hidden; }
/* sem biografia, a ficha abre a aba: sem a linha e o respiro de cima */
.ficha-tecnica:first-child { margin-top: 0; padding-top: 0; border-top: 0; }
.sobre-pessoa .ficha-tecnica { max-width: 720px; }

.estudio-chip { color: var(--cream); text-decoration: none; }
.estudio-chip:hover { color: var(--gold); border-color: rgba(var(--gold-rgb), 0.42); }
.estudio-total { color: var(--muted); font-size: 11px; font-weight: 800; }

/* o mesmo "Ver os N" da faixa "Com a voz de…" da Início */
.ver-todos {
  padding: 4px 8px; border: 0; border-radius: 999px; background: none; color: var(--gold); cursor: pointer;
  font-family: var(--ui); font-size: 12px; font-weight: 700; white-space: nowrap;
}
.ver-todos:hover { text-decoration: underline; text-underline-offset: 3px; }
/* 4 cartões: dois por linha no computador, um embaixo do outro no celular */
.grade-vozes { grid-template-columns: repeat(2, minmax(0, 1fr)); }
@media (max-width: 760px) {
  .grade-vozes { grid-template-columns: minmax(0, 1fr); }
}
.credito-biografia { font-size: 11px; }
.credito-biografia a { color: var(--gold); }
</style>
