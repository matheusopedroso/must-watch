<script setup>
/*
 * Faixa horizontal de títulos da Início (mesmo visual do "Agora na Pluto TV" e do
 * "Continuar Assistindo"): cabeçalho com ícone, título e setas; trilho que arrasta com o mouse.
 *   itens: [{ chave, imagem, titulo, info, selo, seloClasse, ... }]  (o item volta inteiro no @abrir)
 *   formato: 'poster' (2:3, 5 por vez) | 'cena' (16:9, 3 por vez) — nas faixas de mídia
 *            quem decide é o useFaixaMidias, conforme o ajuste de Aparência
 *   slot "icone": troca o ícone (ex.: foto do dublador); slot "acao": link no cabeçalho
 *   secaoInicio: id da seção (utils/secoesInicio.js) — mostra o "⋮" com ocultar/organizar
 *   comMenu: mostra um "⋮" em CADA card e emite "menu" com o item (quem usa monta a folha
 *            de ações com o ModalAcoes, como o Continuar assistindo). É opcional de
 *            propósito: quatro faixas usam este componente, e só uma precisa disso.
 * Some sozinha com menos de `minimo` itens (fora o carregando).
 * As capas só são pedidas com a faixa perto da tela e, de lado, as de duas telas da faixa até a
 * pessoa mexer nela (ver "As capas" abaixo).
 * Carregando e sem título: o cabeçalho também vira esqueleto (o esqueleto da página da pessoa,
 * components/pessoa/EsqueletoPessoa.vue, ainda não sabe qual faixa vem primeiro).
 *
 * Item que é um título (chave, tipo e id): o mesmo tratamento do cartão das grades (CartaoMidia):
 *   - a moldura do status, só no que tem a ver com você (visto, vendo, pausado, ou guardado no
 *     Quero ver / numa lista) — nas sugestões, quase tudo é novo e ficaria tudo contornado;
 *   - as ações: Quero ver, visto e lista, ao passar o mouse; no celular o Quero ver fica à vista e
 *     o resto aparece ao segurar (assets/components/_acoes-cartao.scss, useSegurarParaAcoes).
 *   `semAcoes` desliga as duas coisas (faixas que não são de títulos seus). Com `comMenu` o "⋮" já
 *   faz esse papel, e as ações não aparecem.
 */
import { computed, nextTick, ref, watch } from 'vue'
import { imagem } from '@/services/tmdb/imagens'
import { useTrilho } from '@/composables/useTrilho'
import { usePerto } from '@/composables/usePerto'
import CabecalhoSecao from './CabecalhoSecao.vue'
import MarcaDublagem from './MarcaDublagem.vue'
import PilhaPersonagens from './PilhaPersonagens.vue'
import BotaoQueroVer from './BotaoQueroVer.vue'
import BotaoLista from './BotaoLista.vue'
import BotaoVisto from './BotaoVisto.vue'
import { useDublagemParaAdmin } from '@/composables/useObrasDubladas'
import { useStatusComMoldura } from '@/composables/useStatusComMoldura'
import { useSegurarParaAcoes } from '@/composables/useSegurarParaAcoes'
import { useConfigStore } from '@/stores/config'
import { useHistoricoStore } from '@/stores/historico'
import { useListasStore } from '@/stores/listas'
import { mostraNoCartao } from '@/utils/aparencia'

const props = defineProps({
  id: { type: String, required: true },
  titulo: { type: String, default: '' },
  icone: { type: String, default: '✦' },
  itens: { type: Array, default: () => [] },
  formato: { type: String, default: 'poster' },
  carregando: { type: Boolean, default: false },
  minimo: { type: Number, default: 3 },
  rotulo: { type: String, default: '' },
  total: { type: Number, default: null }, // a quantidade ao lado do nome (CabecalhoSecao)
  secaoInicio: { type: String, default: '' }, // id em utils/secoesInicio.js: mostra o "⋮" (ocultar/organizar)
  comMenu: { type: Boolean, default: false }, // "⋮" em cada card (ver o comentário no topo)
  semAcoes: { type: Boolean, default: false }, // sem a moldura do status e as ações (ver o topo)
  nomeUmaLinha: { type: Boolean, default: false }, // o nome numa linha só, com reticências (a dica mostra inteiro)
})
const emit = defineEmits(['abrir', 'menu'])

const trilhoRef = ref(null)
const temDublagemAdmin = useDublagemParaAdmin() // admin: "D" nos títulos com dublagem cadastrada
const trilho = useTrilho(trilhoRef)
/* as capas: só com a faixa a até uma tela de distância (composables/usePerto.js) e, de lado, as
   que cabem em duas telas dela até a pessoa mexer (useTrilho → pedeImagem) */
const perto = usePerto(trilhoRef)
const pedeCapa = (i) => perto.value && trilho.pedeImagem(i)
watch(() => props.itens.length, () => nextTick(trilho.atualizar))

/* os itens que são títulos: moldura do status e ações (ver o topo) */
const config = useConfigStore()
const historico = useHistoricoStore()
const listas = useListasStore()
const ehTitulo = (item) => Boolean(item?.chave && item.tipo && item.id)
const comAcoes = computed(() => !props.semAcoes && !props.comMenu && mostraNoCartao(config.aparencia, 'acoes'))
const titulos = computed(() => (props.semAcoes ? [] : props.itens.filter(ehTitulo)))
// "para assistir" só quando você guardou (Quero ver ou lista): composables/useStatusComMoldura.js
const statusComMoldura = useStatusComMoldura(() => titulos.value)
const statusDoItem = (item) => (props.semAcoes || !ehTitulo(item) ? null : statusComMoldura(item))
// o Quero ver não faz sentido no que você já viu (a não ser que ainda esteja nele, para dar para tirar)
const mostraQueroVer = (item) => !historico.jaAssistiu(item.chave) || listas.estaEmQueroVer(item.chave)

/* segurar o cartão no celular mostra as ações dele; o fim do "segurar" não abre o título */
const { aberta, engolirClique } = useSegurarParaAcoes(trilhoRef, {
  ativo: () => comAcoes.value,
  qual: (evento) => evento?.target?.closest?.('[data-chave]')?.dataset?.chave ?? null,
})
function abrir(item) {
  if (engolirClique()) return
  emit('abrir', item)
}
</script>

<template>
  <section
    v-if="(carregando && !itens.length) || itens.length >= minimo"
    class="faixa"
    :class="[`faixa-${formato}`, { 'nome-uma-linha': nomeUmaLinha }]"
    :aria-labelledby="titulo ? `${id}-titulo` : undefined"
    :aria-busy="carregando || undefined"
  >
    <div v-if="!titulo" class="cabecalho-secao" aria-hidden="true">
      <span class="cabecalho-secao-titulo">
        <span class="cabecalho-secao-icone esqueleto"></span>
        <span class="esqueleto esqueleto-titulo-secao radius-sx"></span>
      </span>
    </div>
    <CabecalhoSecao
      v-else
      :id="id"
      :titulo="titulo"
      :icone="icone"
      :total="total"
      :secao-inicio="secaoInicio"
      :pode-voltar="trilho.podeVoltar.value"
      :pode-avancar="trilho.podeAvancar.value"
      @voltar="trilho.rolar(-1)"
      @avancar="trilho.rolar(1)"
    >
      <template v-if="$slots.icone" #icone><slot name="icone" /></template>
      <template v-if="$slots.acao" #acao><slot name="acao" /></template>
    </CabecalhoSecao>

    <div
      ref="trilhoRef"
      class="faixa-trilho d-grid gap-default"
      :class="{ arrastando: trilho.arrastando.value }"
      role="list"
      :aria-label="rotulo || titulo"
      v-on="trilho.eventos"
    >
      <template v-if="carregando && !itens.length">
        <div v-for="n in 8" :key="n" class="faixa-item d-grid gap-sx" aria-hidden="true">
          <div class="faixa-capa esqueleto radius-default" />
          <!-- o lugar do nome (duas linhas) e da linha de baixo, do tamanho do item pronto -->
          <div class="faixa-esq-texto d-grid gap-sx">
            <div class="esqueleto faixa-linha" />
            <div class="esqueleto faixa-linha curta" />
          </div>
        </div>
      </template>
      <div
        v-for="(item, i) in itens"
        :key="item.chave"
        class="faixa-item cartao-vivo d-grid gap-sx"
        :class="{ 'tem-acoes': comAcoes && ehTitulo(item), 'acoes-abertas': aberta === item.chave }"
        :data-chave="item.chave"
        role="listitem"
      >
        <div class="faixa-capa-caixa">
          <button class="faixa-capa capa-viva radius-default overflow-hidden" :class="{ 'sem-cena': item.semCena }" type="button" @click="abrir(item)">
            <!-- o nome do botão é o que se vê: o título (no alt da capa) e o selo ("Novo", "Estreia") -->
            <img v-if="item.imagem" v-surgir draggable="false" :src="pedeCapa(i) ? imagem(item.imagem, formato === 'cena' ? 'g' : 'c') : undefined" :alt="item.titulo" loading="lazy" />
            <span v-else class="faixa-sem-capa p-sx">{{ item.titulo }}</span>
            <span v-if="item.selo" class="faixa-selo" :class="item.seloClasse">{{ item.selo }}</span>
            <!-- onde assistir (item.servico: { nome, logo }): o logo pequeno no canto, em vez de uma linha de texto -->
            <img v-if="item.servico?.logo" class="logo-servico pequeno faixa-servico" :src="imagem(item.servico.logo, 'p')" :alt="item.servico.nome" :title="item.servico.nome" loading="lazy" draggable="false" />
            <MarcaDublagem v-if="temDublagemAdmin(item)" class="faixa-marca" />
            <!-- os rostos dos personagens dublados (página do dublador: item.personagens) -->
            <PilhaPersonagens v-if="item.personagens?.length" class="faixa-personagens" :class="{ 'com-marca': temDublagemAdmin(item) }" :personagens="item.personagens" />
          </button>
          <span
            v-if="statusDoItem(item)"
            class="moldura-status"
            :style="{ '--cor-status': `var(--status-${statusDoItem(item).id})`, '--fracao': statusDoItem(item).fracao ?? 1 }"
            aria-hidden="true"
          />
          <!-- as ações, fora do botão da capa (botão dentro de botão não vale) -->
          <template v-if="comAcoes && ehTitulo(item)">
            <BotaoQueroVer v-if="mostraQueroVer(item)" :midia="item" class="acao-cartao faixa-acao canto-sup-dir" />
            <BotaoVisto :midia="item" class="acao-cartao extra faixa-acao canto-inf-esq" />
            <BotaoLista :midia="item" class="acao-cartao extra faixa-acao canto-inf-dir" />
          </template>
        </div>
        <!-- fora do botão da capa, senão clicar no "⋮" abriria o título junto -->
        <button
          v-if="comMenu"
          class="faixa-menu"
          type="button"
          :aria-label="`Opções de ${item.titulo}`"
          @click.stop="emit('menu', item)"
        >⋮</button>
        <strong class="faixa-titulo nome-vivo" :title="item.titulo">{{ item.titulo }}</strong>
        <small v-if="item.info" class="faixa-info" :title="item.info">{{ item.info }}</small>
      </div>
    </div>
  </section>
</template>

<style scoped>
/* o espaço embaixo; quem põe a faixa dentro de um bloco próprio zera pela variável (ex.: o painel
   do tema, _painel-tema.scss) — um seletor de fora não vence o scoped daqui */
.faixa { margin-bottom: var(--faixa-margem, 32px); } /* largura do container da página (HomeView) */
.faixa-trilho {
  grid-auto-flow: column;
  overflow-x: auto; scrollbar-width: none; scroll-snap-type: x proximity; padding-bottom: 8px;
}
.faixa-trilho::-webkit-scrollbar { display: none; }
/* pôster: 5, 6 ou 8 por vez conforme a tela (--faixa-posteres); 4 no tablet; no celular 2 e a
   ponta do 3º, para mostrar que rola */
.faixa-poster .faixa-trilho { grid-auto-columns: calc((100% - (var(--faixa-posteres) - 1) * 16px) / var(--faixa-posteres)); }
/* cena 16:9: 3, 4 ou 5 por vez (--faixa-cenas); 2 no tablet; 1 e meio no celular */
.faixa-cena .faixa-trilho { grid-auto-columns: calc((100% - (var(--faixa-cenas) - 1) * 16px) / var(--faixa-cenas)); }
@media (max-width: 860px) {
  .faixa-poster .faixa-trilho { grid-auto-columns: calc((100% - 3 * 16px) / 4); }
  .faixa-cena .faixa-trilho { grid-auto-columns: calc((100% - 16px) / 2); }
}
@media (max-width: 560px) {
  .faixa-poster .faixa-trilho { grid-auto-columns: calc((100% - 2 * 16px) / 2.4); }
  .faixa-cena .faixa-trilho { grid-auto-columns: calc((100% - 16px) / 1.5); }
}
@media (hover: hover) and (pointer: fine) { .faixa-trilho { cursor: grab; } }
.faixa-trilho.arrastando { cursor: grabbing; scroll-snap-type: none; user-select: none; }
.faixa-item { position: relative; min-width: 0; scroll-snap-align: start; align-content: start; }
/* mesmo "⋮" do Continuar assistindo, para os cards da Início falarem a mesma língua */
.faixa-menu {
  position: absolute;
  top: 4px;
  right: 4px;
  z-index: 3;
  width: 32px;
  height: 32px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: #fff;
  font-size: 1.5rem;
  line-height: 1;
  text-shadow: 0 1px 8px rgba(0, 0, 0, 0.55);
  cursor: pointer;
}
.faixa-menu:hover { background: rgba(var(--ink-rgb), 0.45); }
/* a capa com o que vai por cima dela (moldura do status e ações) */
.faixa-capa-caixa { position: relative; }
.faixa-acao { position: absolute; z-index: 2; }
.canto-sup-dir { top: 8px; right: 8px; }
.canto-inf-esq { bottom: 8px; left: 8px; }
.canto-inf-dir { bottom: 8px; right: 8px; }
/* com as ações à vista, o selo de baixo (cena) e o "D" saem da frente delas. Os rostos dos personagens
   FICAM (passar o mouse neles mostra os nomes): moram fora do canto, ao lado do botão de lista.
   No celular as ações abrem por cima de tudo (segurar o card): aí os rostos saem também. */
.faixa-selo, .faixa-marca, .faixa-personagens { transition: opacity 0.15s ease; }
.acoes-abertas .faixa-marca, .acoes-abertas .faixa-personagens, .faixa-cena .acoes-abertas .faixa-selo { opacity: 0; }
@media (hover: hover) and (pointer: fine) {
  .tem-acoes:is(:hover, :focus-within) .faixa-marca,
  .faixa-cena .tem-acoes:is(:hover, :focus-within) .faixa-selo { opacity: 0; }
}
.faixa-capa {
  position: relative; display: block; width: 100%; padding: 0; border: 1px solid rgba(var(--cream-rgb), 0.1);
  background: var(--ink-2); cursor: pointer;
}
.faixa-poster .faixa-capa { aspect-ratio: 2 / 3; }
.faixa-cena .faixa-capa { aspect-ratio: 16 / 9; border: 0; }
.faixa-capa img { display: block; width: 100%; height: 100%; object-fit: cover; }
/* título sem cena numa faixa de cena: o pôster aparece inteiro dentro do quadro, em vez de
   virar uma tira do meio dele (ver composables/useFaixaMidias.js) */
.faixa-capa.sem-cena img { object-fit: contain; background: var(--ink-2); }
.faixa-sem-capa { display: grid; place-items: center; height: 100%; color: var(--muted); font-size: 0.75rem; text-align: center; }
/* selo no padrão dos cards do app (CartaoNovidade / Continuar Assistindo) */
.faixa-selo {
  position: absolute; left: 8px; bottom: 8px; z-index: 1; padding: 4px 8px; border-radius: var(--raio-pilula);
  background: rgba(var(--veu-rgb), 0.82); color: var(--cream); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px);
  font-family: var(--ui); font-size: var(--texto-min); font-weight: 800; letter-spacing: 0.08em; line-height: 1.2;
  text-transform: uppercase; white-space: nowrap;
}
/* no pôster, o selo fica em cima: embaixo ele tapava o nome que vem na arte (ex.: "SILO") */
.faixa-poster .faixa-selo { top: 8px; bottom: auto; }
.faixa-marca { position: absolute; right: 8px; bottom: 8px; z-index: 1; }
/* os rostos dos personagens: canto de baixo à direita, na linha do "D" do admin e à esquerda dele
   (o D, 30px, continua no canto: diz que a obra já tem dublagem cadastrada) */
.faixa-personagens { position: absolute; right: 8px; bottom: 8px; z-index: 1; }
/* o canto de baixo à direita é do "D" ou, com o mouse em cima, do botão de lista (32px): os rostos
   ficam sempre ao lado dele, para nunca ficarem por baixo do botão */
.faixa-personagens.com-marca, .tem-acoes .faixa-personagens { right: 46px; }
/* o logo do serviço no canto de cima à esquerda (o da direita é do "Quero ver"); no pôster com selo,
   logo abaixo dele. O tamanho é o do .logo-servico.pequeno (a regra da capa, logo acima, é para a arte) */
.faixa-capa .faixa-servico { position: absolute; top: 8px; left: 8px; z-index: 1; width: 24px; height: 24px; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.45); }
.faixa-poster .faixa-selo ~ .faixa-servico { top: 36px; }
:global(.home .faixa-poster .faixa-capa .faixa-selo ~ .faixa-servico) { top: 32px; }
.faixa-selo.novo { background: var(--gold); color: var(--sobre-destaque); }
.faixa-selo.gratis { background: var(--teal); color: var(--sobre-teal); }
/* na Início, o selo é discreto (a referência: o pôster fala sozinho): menor, sem o fundo colorido.
   O :global() envolve o seletor inteiro (o Vue descarta o que vem depois dele) e sai sem o atributo
   do scoped: o .faixa-capa a mais garante que vence as regras acima */
:global(.home .faixa-capa .faixa-selo) { padding: 2px 8px; letter-spacing: 0.04em; font-weight: 700; }
:global(.home .faixa-capa .faixa-selo.gratis) { background: rgba(var(--veu-rgb), 0.82); color: var(--teal); }
/* prazo acabando ("Saindo do streaming": último dia, até sexta…) */
.faixa-selo.alerta { background: rgba(var(--perigo-rgb), 0.92); color: var(--cream); }
/* o nome: o mesmo das grades (CartaoMidia .titulo) — duas linhas no máximo, com o lugar reservado */
.faixa-titulo {
  display: -webkit-box; min-height: calc(2 * 1.3em); overflow: hidden; color: var(--cream);
  font-family: var(--ui); font-size: 0.875rem; font-weight: 700; line-height: 1.3;
  -webkit-line-clamp: 2; -webkit-box-orient: vertical;
}
/* páginas de pessoa e estúdio: uma linha só (o title do <strong> mostra o nome inteiro) */
.nome-uma-linha .faixa-titulo { display: block; min-height: 0; text-overflow: ellipsis; white-space: nowrap; }
.nome-uma-linha .faixa-esq-texto { min-height: calc(1.3 * 0.875rem + 8px + 1.25 * 0.75rem); }
.faixa-info { overflow: hidden; color: var(--muted); font-size: 0.75rem; line-height: 1.25; text-overflow: ellipsis; white-space: nowrap; }
/* nome em duas linhas (1.3 × 0.875rem) + 8px + a linha de baixo (1.25 × 0.75rem): a altura do item pronto */
.faixa-esq-texto { align-content: start; min-height: calc(2.6 * 0.875rem + 8px + 1.25 * 0.75rem); }
.faixa-linha { height: 12px; width: 70%; border-radius: var(--raio-pilula); }
.faixa-linha.curta { width: 40%; height: 10px; }
.faixa-capa.esqueleto { border: 0; }
</style>
