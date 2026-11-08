<script setup>
/*
 * /rankear/:origem — a Tier List de uma franquia (do TMDB) ou de uma coleção do Must Watch: os
 * títulos em faixas S, A, B, C e D, e o que falta em "Sem nota" (utils/tierList.js).
 *   PC: arrasta o pôster de uma faixa para outra (e muda a ordem dentro dela).
 *   Celular: toca no pôster e depois na letra da faixa (ou segura e arrasta). O teclado faz o mesmo:
 *   Enter no pôster, Enter na letra.
 * Os que você já viu ficam em destaque; "Só os que vi" esconde os outros (só some da vista: a
 * posição deles fica guardada).
 * Custos: os títulos vêm da franquia (TMDB, em cache) ou da coleção (1 leitura, guardada no
 * aparelho); a sua Tier List, 1 leitura; salvar, 1 gravação depois que você para de mexer.
 * O arrasto: composables/useArrastoEntreListas.js (SortableJS, baixado só nesta tela).
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRoute } from 'vue-router'
import { useArrastoEntreListas } from '@/composables/useArrastoEntreListas'
import TopoPagina from '@/components/TopoPagina.vue'
import BarraFiltros from '@/components/BarraFiltros.vue'
import BotaoVoltar from '@/components/BotaoVoltar.vue'
import AmbienteCena from '@/components/AmbienteCena.vue'
import ErroCarregar from '@/components/ErroCarregar.vue'
import IconeApp from '@/components/IconeApp.vue'
import { imagem } from '@/services/tmdb/imagens'
import { franquiaDoTmdb } from '@/services/tmdb/relacionados'
import { carregarColecao } from '@/repositorios/colecoes'
import { lerTierList, salvarTierList } from '@/repositorios/tierLists'
import { useContaStore } from '@/stores/conta'
import { useHistoricoStore } from '@/stores/historico'
import { useUiStore } from '@/stores/ui'
import { nomeDaFranquia } from '@/utils/franquia'
import { tipoDoErro } from '@/utils/erroCarregar'
import { FAIXAS, SEM_NOTA, faixasVazias, mesmasFaixas, montarFaixas, mover, origemDoParam, paraGravar, totalRankeado } from '@/utils/tierList'

const route = useRoute()
const conta = useContaStore()
const historico = useHistoricoStore()
const ui = useUiStore()

const origem = computed(() => origemDoParam(route.params.origem))
const nome = ref('')
const fundo = ref(null)
const faixas = ref(faixasVazias())
const carregando = ref(true)
const erro = ref(null)
let salvo = null // o que está no banco (as chaves), para não regravar o que não mudou

async function carregar() {
  carregando.value = true
  erro.value = null
  salvo = null
  const o = origem.value
  if (!o) { erro.value = 'nao-existe'; carregando.value = false; return }
  try {
    const [dados, minha] = await Promise.all([
      o.tipo === 'franquia' ? franquiaDoTmdb(o.id) : carregarColecao(o.id),
      lerTierList(conta.usuario?.uid, o).catch(() => null),
    ])
    const itens = o.tipo === 'franquia' ? dados?.filmes : dados?.titulos
    if (!itens?.length) { erro.value = 'nao-existe'; return }
    nome.value = o.tipo === 'franquia' ? nomeDaFranquia(dados.nome) : dados.nome
    fundo.value = dados.fundo || itens.find((m) => m.fundo)?.fundo || null
    faixas.value = montarFaixas(itens, minha?.faixas)
    salvo = paraGravar(faixas.value)
  } catch (e) {
    erro.value = tipoDoErro(e)
  } finally {
    carregando.value = false
  }
}
watch(() => route.params.origem, carregar, { immediate: true })

/* ─── salvar: 1 gravação quando a pessoa para de mexer (e ao sair da tela) ─── */
const estado = ref('') // '' | 'salvando' | 'salvo' | 'erro'
let relogio = 0
async function salvar() {
  clearTimeout(relogio)
  const agora = paraGravar(faixas.value)
  if (!salvo || mesmasFaixas(agora, salvo) || !conta.usuario?.uid) return
  estado.value = 'salvando'
  try {
    await salvarTierList(conta.usuario.uid, origem.value, { nome: nome.value, faixas: faixas.value, fundo: fundo.value })
    salvo = agora
    estado.value = 'salvo'
  } catch (e) {
    estado.value = 'erro'
    ui.avisar(e?.message?.includes('conta') ? e.message : 'Não deu para salvar a sua Tier List agora.', { icone: 'aviso' })
  }
}
watch(faixas, () => {
  if (carregando.value) return
  clearTimeout(relogio)
  relogio = setTimeout(salvar, 1200)
}, { deep: true })
onBeforeRouteLeave(() => { salvar() })
onBeforeUnmount(() => { salvar() })

/* ─── mover: tocar no pôster e depois na faixa (celular e teclado) ─── */
const escolhido = ref(null) // a chave do pôster tocado
const tituloEscolhido = computed(() => [...FAIXAS, SEM_NOTA].flatMap((f) => faixas.value[f]).find((m) => m.chave === escolhido.value)?.titulo || '')
function tocar(item) {
  escolhido.value = escolhido.value === item.chave ? null : item.chave
}
function moverPara(faixa) {
  if (!escolhido.value) return
  faixas.value = mover(faixas.value, escolhido.value, faixa)
  escolhido.value = null
}
// arrastar (PC e celular, segurando): composables/useArrastoEntreListas.js
const arrasto = useArrastoEntreListas({
  aoSoltar: (chave, para, indice) => { faixas.value = mover(faixas.value, chave, para, indice); escolhido.value = null },
})
// o escolhido já está em "Sem nota" (a barra não oferece mandar para lá)
const naSemNota = computed(() => faixas.value[SEM_NOTA].some((m) => m.chave === escolhido.value))

/* ─── a vista ─── */
const soVistos = ref(false)
const visto = (m) => historico.jaAssistiu(m.chave)
const total = computed(() => [...FAIXAS, SEM_NOTA].reduce((s, f) => s + faixas.value[f].length, 0))
const rankeados = computed(() => totalRankeado(faixas.value))
// carregando: um espaço no lugar do nome, para a linha já existir (o topo não cresce quando ele chega)
const resumo = computed(() => (carregando.value ? '\u00a0' : nome.value))
const descricao = computed(() => (total.value
  ? `${rankeados.value} de ${total.value} rankeados. Arraste os pôsteres para as faixas — no celular, toque no pôster e depois na letra.`
  : 'Arraste os pôsteres para as faixas — no celular, toque no pôster e depois na letra.'))
const voltarPara = computed(() => (origem.value?.tipo === 'colecao'
  ? { name: 'colecao', params: { slug: origem.value.id } }
  : origem.value ? { name: 'franquia', params: { id: origem.value.id } } : '/'))

</script>

<template>
  <AmbienteCena :cena="fundo" />
  <TopoPagina titulo="Tier List" :resumo="resumo" :descricao="descricao">
    <template #voltar><BotaoVoltar :para="voltarPara" :rotulo="origem?.tipo === 'colecao' ? 'Coleção' : 'Franquia'" /></template>
  </TopoPagina>

  <!-- a barra das telas (BarraFiltros): o filtro à esquerda, o "Salvo ✓" à direita -->
  <BarraFiltros>
    <button type="button" class="chip" :class="{ ativo: soVistos }" :aria-pressed="soVistos" @click="soVistos = !soVistos">Só os que vi</button>
    <template v-if="estado" #direita>
      <span class="estado" :class="estado" aria-live="polite">
        {{ estado === 'salvando' ? 'Salvando…' : estado === 'salvo' ? 'Salvo ✓' : 'Não salvou' }}
      </span>
    </template>
  </BarraFiltros>

  <div class="tier largura-conteudo d-grid gap-md" :class="{ 'so-vistos': soVistos, arrastando: arrasto.ativo.value }">
    <ErroCarregar v-if="erro" :tipo="erro" o-que="a Tier List" @tentar="carregar" />

    <!-- esqueleto: as cinco faixas e o "Sem nota" com a altura da tela pronta -->
    <template v-else-if="carregando">
      <div class="faixas d-grid gap-sx" aria-hidden="true">
        <div v-for="f in FAIXAS" :key="f" class="faixa d-flex" :class="`faixa-${f.toLowerCase()}`">
          <span class="letra">{{ f }}</span>
          <span class="area" />
        </div>
      </div>
      <div class="sem-nota d-grid gap-sx" aria-hidden="true">
        <span class="esqueleto esqueleto-titulo-secao radius-sx" />
        <div class="area d-flex flex-wrap gap-sx">
          <span v-for="n in 8" :key="n" class="poster esqueleto radius-sx" />
        </div>
      </div>
    </template>

    <template v-else>
      <!-- flutuando embaixo (não empurra as faixas): depois de tocar num pôster, as faixas à mão —
           no celular o "Sem nota" fica longe das letras, e assim não precisa rolar -->
      <div v-if="escolhido" class="barra-mover d-grid gap-sx radius-default" role="group" :aria-label="`Mover ${tituloEscolhido}`">
        <p class="m-0" aria-live="polite">Mover <b>{{ tituloEscolhido }}</b> para</p>
        <div class="d-flex align-center justify-center gap-sx">
          <button v-for="f in FAIXAS" :key="f" type="button" class="mini-letra" :class="`faixa-${f.toLowerCase()}`" :aria-label="`Faixa ${f}`" @click="moverPara(f)">{{ f }}</button>
          <button v-if="!naSemNota" type="button" class="btn-secundario pequeno" @click="moverPara(SEM_NOTA)">Sem nota</button>
          <button type="button" class="botao-icone fechar-barra" aria-label="Desistir" @click="escolhido = null"><IconeApp nome="fechar" /></button>
        </div>
      </div>

      <div class="faixas d-grid gap-sx" :class="{ escolhendo: escolhido }">
        <div v-for="f in FAIXAS" :key="f" class="faixa d-flex" :class="`faixa-${f.toLowerCase()}`">
          <button type="button" class="letra" :aria-label="escolhido ? `Mover para a faixa ${f}` : `Faixa ${f}`" :disabled="!escolhido" @click="moverPara(f)">{{ f }}</button>
          <div :ref="arrasto.lista" class="area d-flex flex-wrap gap-sx" :data-lista="f" role="group" :aria-label="`Faixa ${f}`">
            <button
              v-for="m in faixas[f]"
              :key="m.chave"
              :data-chave="m.chave"
              type="button"
              class="poster radius-sx overflow-hidden"
              :class="{ escolhido: escolhido === m.chave, 'nao-visto': !visto(m) }"
              :aria-pressed="escolhido === m.chave"
              :title="m.titulo"
              @click="tocar(m)"
            >
              <img v-if="m.poster" :src="imagem(m.poster, 'p')" :alt="m.titulo" loading="lazy" draggable="false" />
              <span v-else class="sem-capa p-sx">{{ m.titulo }}</span>
            </button>
          </div>
        </div>
      </div>

      <section class="sem-nota d-grid gap-sx" aria-labelledby="sem-nota-titulo">
        <button type="button" class="sem-nota-titulo d-flex align-center gap-sx" :disabled="!escolhido" @click="moverPara(SEM_NOTA)">
          <span id="sem-nota-titulo">Sem nota</span>
          <span class="txt-color-muted">{{ faixas[SEM_NOTA].length }}</span>
        </button>
        <div :ref="arrasto.lista" class="area d-flex flex-wrap gap-sx" :data-lista="SEM_NOTA" role="group" aria-label="Sem nota">
          <button
            v-for="m in faixas[SEM_NOTA]"
            :key="m.chave"
            :data-chave="m.chave"
            type="button"
            class="poster radius-sx overflow-hidden"
            :class="{ escolhido: escolhido === m.chave, 'nao-visto': !visto(m) }"
            :aria-pressed="escolhido === m.chave"
            :title="m.titulo"
            @click="tocar(m)"
          >
            <img v-if="m.poster" :src="imagem(m.poster, 'p')" :alt="m.titulo" loading="lazy" draggable="false" />
            <span v-else class="sem-capa p-sx">{{ m.titulo }}</span>
          </button>
        </div>
        <p v-if="!faixas[SEM_NOTA].length" class="txt-color-muted m-0">Tudo rankeado ✓</p>
      </section>
    </template>
  </div>
</template>

<style scoped>
/* as cores das faixas: o clássico das tier lists, do vermelho (S) ao azul (D) */
.tier {
  --tier-s: #ff7f7f; --tier-a: #ffbf7f; --tier-b: #ffdf7f; --tier-c: #bfff7f; --tier-d: #7fbfff;
  --poster-l: 72px;
  grid-template-columns: minmax(0, 1fr);
  padding-block: 24px 48px;
}
@media (max-width: 560px) { .tier { --poster-l: 56px; } }

.faixa {
  min-height: calc(var(--poster-l) * 1.5 + 16px);
  border: 1px solid rgba(var(--cream-rgb), 0.08);
  border-radius: var(--raio);
  background: rgba(var(--ink-2-rgb), 0.6);
  overflow: hidden;
}
.letra {
  flex: 0 0 64px;
  display: grid;
  place-items: center;
  padding: 0;
  border: 0;
  background: var(--cor-faixa);
  color: var(--ink);
  font-family: var(--display);
  font-size: 1.75rem;
  font-weight: 800;
}
.letra:disabled { cursor: default; }
.escolhendo .letra { cursor: pointer; box-shadow: inset 0 0 0 3px rgba(var(--ink-rgb), 0.35); }
.escolhendo .letra:hover, .letra:focus-visible { filter: brightness(1.08); outline: none; box-shadow: inset 0 0 0 3px var(--ink); }
.faixa-s { --cor-faixa: var(--tier-s); }
.faixa-a { --cor-faixa: var(--tier-a); }
.faixa-b { --cor-faixa: var(--tier-b); }
.faixa-c { --cor-faixa: var(--tier-c); }
.faixa-d { --cor-faixa: var(--tier-d); }
.area { flex: 1 1 auto; min-width: 0; align-content: flex-start; padding: 8px; }
.faixa .area { min-height: 100%; }
@media (max-width: 560px) { .letra { flex-basis: 48px; font-size: 1.375rem; } }

.poster {
  position: relative;
  flex: 0 0 var(--poster-l);
  width: var(--poster-l);
  aspect-ratio: 2 / 3;
  padding: 0;
  border: 1px solid rgba(var(--cream-rgb), 0.12);
  background: var(--ink-2);
  cursor: grab;
  touch-action: manipulation;
  transition: opacity 0.15s, box-shadow 0.15s, transform 0.15s;
}
.poster img { display: block; width: 100%; height: 100%; object-fit: cover; pointer-events: none; user-select: none; }
.sem-capa { display: grid; place-items: center; height: 100%; color: var(--muted); font-size: 0.75rem; line-height: 1.2; text-align: center; }
/* os que você ainda não viu: apagados (os vistos ficam em destaque) */
.poster.nao-visto { opacity: 0.45; filter: grayscale(0.6); }
.poster.nao-visto:hover, .poster.nao-visto.escolhido { opacity: 0.85; filter: none; }
.so-vistos .poster.nao-visto { display: none; }
.poster.escolhido { box-shadow: 0 0 0 2px var(--selecao); transform: translateY(-2px); }
.poster:focus-visible { outline: 2px solid var(--gold); outline-offset: 2px; }
/* o arrasto (composables/useArrastoEntreListas.js): o lugar vago, o segurado e a cópia que segue o ponteiro */
.arrasto-fantasma { opacity: 0.35; }
.arrasto-segurado { box-shadow: 0 8px 24px rgba(0, 0, 0, 0.5); }
:global(.arrasto-voando) { opacity: 0.9 !important; box-shadow: 0 12px 32px rgba(0, 0, 0, 0.6); }
.arrastando .poster { cursor: grabbing; }

.sem-nota-titulo {
  justify-self: start;
  padding: 0;
  border: 0;
  background: none;
  color: var(--cream);
  font-family: var(--ui);
  font-size: 1.125rem;
  font-weight: 700;
  line-height: 1; /* a altura do esqueleto (esqueleto-titulo-secao) */
}
.sem-nota-titulo:disabled { cursor: default; }
.sem-nota-titulo:not(:disabled) { cursor: pointer; }
.sem-nota-titulo .txt-color-muted { font-size: 0.875rem; font-weight: 500; }
.sem-nota .area { min-height: calc(var(--poster-l) * 1.5 + 16px); padding: 8px 0; }
.barra-mover {
  position: fixed;
  left: 50%;
  bottom: 24px;
  z-index: 30;
  width: max-content;
  max-width: calc(100% - 32px);
  padding: 8px 16px;
  transform: translateX(-50%);
  background: rgba(var(--ink-2-rgb), 0.96);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.5), 0 0 0 1px rgba(var(--gold-rgb), 0.4);
  color: var(--muted);
  font-size: 0.875rem;
  text-align: center;
}
.barra-mover b { color: var(--cream); }
.mini-letra {
  width: 40px; height: 40px; padding: 0; border: 0; border-radius: var(--raio-sx);
  background: var(--cor-faixa); color: var(--ink); font-family: var(--display); font-size: 1.125rem; font-weight: 800; cursor: pointer;
}
.mini-letra:hover, .mini-letra:focus-visible { filter: brightness(1.1); outline: 2px solid var(--cream); outline-offset: 2px; }
/* celular: acima da barra de baixo e do botão "Mais" */
@media (max-width: 760px) { .barra-mover { bottom: calc(env(safe-area-inset-bottom) + 152px); } }
.estado { color: var(--muted); font-size: 0.75rem; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; }
.estado.salvo { color: var(--teal); }
.estado.erro { color: var(--perigo); }
@media (prefers-reduced-motion: reduce) { .poster { transition: none; } }
</style>
