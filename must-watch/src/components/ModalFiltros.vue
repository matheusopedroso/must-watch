<script setup>
/*
  Filtros extras da Sessão do dia, numa folha que sobe de baixo.
  As mudanças ficam num rascunho e só valem ao tocar em "Aplicar".
*/
import IconeApp from '@/components/IconeApp.vue'
import { ref, computed, watch } from 'vue'
import ModalBase from './ModalBase.vue'
import FaixaDupla from './FaixaDupla.vue'
import { CATALOGO_GENEROS } from '@/stores/config'
import {
  useSessaoStore,
  FILTROS_RAPIDOS,
  ANO_INICIAL,
  CLASSIFICACOES_ETARIAS,
  classificacoesValidas,
  extrasPadrao,
} from '@/stores/sessao'
import { useUiStore } from '@/stores/ui'
import { TV_FORMATOS_BR } from '@/utils/tvBrasil'

const props = defineProps({ aberto: { type: Boolean, default: false } })
const emit = defineEmits(['fechar'])
const sessao = useSessaoStore()
const ui = useUiStore()
const anoAtual = new Date().getFullYear()

const rascunho = ref(extrasPadrao())
const abertos = ref(new Set())


const SECOES = [
  { id: 'formatoTv', titulo: 'Formato de TV' },
  { id: 'rapido', titulo: 'Estilo de descoberta' },
  { id: 'ano', titulo: 'Ano de lançamento' },
  { id: 'nota', titulo: 'Nota' },
  { id: 'genero', titulo: 'Gênero' },
  { id: 'classificacao', titulo: 'Classificação etária' },
]

function alternarSecao(id) {
  const novo = new Set(abertos.value)
  if (novo.has(id)) novo.delete(id)
  else novo.add(id)
  abertos.value = novo
}

/* texto que aparece ao lado do título de cada seção, mesmo fechada */
function resumo(id) {
  const r = rascunho.value
  if (id === 'formatoTv') return sessao.tipoConteudo === 'serie' ? (TV_FORMATOS_BR.find((f) => f.id === sessao.formatoTv)?.rotulo || 'Séries') : 'Qualquer'
  if (id === 'rapido') return sessao.filtroRapido === 'sugestao' ? 'Sugestão' : FILTROS_RAPIDOS.find((f) => f.id === sessao.filtroRapido)?.rotulo || 'Sugestão'
  if (id === 'ano') return r.anoMin > ANO_INICIAL || r.anoMax < anoAtual ? `${r.anoMin} – ${r.anoMax}` : 'Qualquer'
  if (id === 'nota') return r.notaMin > 0 || r.notaMax < 10 ? `${formatarNota(r.notaMin)} – ${formatarNota(r.notaMax)}` : 'Qualquer'
  if (id === 'genero') {
    if (!r.generos.length) return 'Qualquer'
    return r.generos.length === 1 ? CATALOGO_GENEROS.find((g) => g.id === r.generos[0])?.nome : `${r.generos.length} gêneros`
  }
  if (id === 'classificacao') {
    if (!r.classificacoes.length) return 'Qualquer'
    return CLASSIFICACOES_ETARIAS.filter((c) => r.classificacoes.includes(c.id))
      .map((c) => c.rotulo)
      .join(', ')
  }
  return ''
}
const formatarNota = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(1))

const faixaAno = computed({
  get: () => [rascunho.value.anoMin, rascunho.value.anoMax],
  set: ([a, b]) => Object.assign(rascunho.value, { anoMin: a, anoMax: b }),
})
const faixaNota = computed({
  get: () => [rascunho.value.notaMin, rascunho.value.notaMax],
  set: ([a, b]) => Object.assign(rascunho.value, { notaMin: a, notaMax: b }),
})

function alternarNaLista(campo, valor) {
  const lista = rascunho.value[campo]
  rascunho.value[campo] = lista.includes(valor) ? lista.filter((v) => v !== valor) : [...lista, valor]
}

const temAlgo = computed(() => SECOES.some((s) => resumo(s.id) !== 'Qualquer'))

function limparTudo() {
  rascunho.value = extrasPadrao()
}
function aplicar() {
  sessao.aplicarExtras(rascunho.value)
  ui.avisar(sessao.extrasAtivos ? 'Filtros aplicados ✓' : 'Filtros limpos — sorteio do dia normal')
  emit('fechar')
}

/* ao abrir: copia os filtros atuais para o rascunho */
watch(
  () => props.aberto,
  (aberto) => {
    if (!aberto) return
    const e = sessao.filtrosExtras
    rascunho.value = { ...e, generos: [...e.generos], classificacoes: classificacoesValidas(e.classificacoes) }
    // abre as seções que já têm filtro; se nenhuma tiver, abre a de ano
    const comFiltro = SECOES.filter((s) => resumo(s.id) !== 'Qualquer').map((s) => s.id)
    abertos.value = new Set(comFiltro.length ? comFiltro : ['ano'])
  },
  { immediate: true },
)
</script>

<template>
  <ModalBase :aberto="aberto" rotulo="Filtros" @fechar="emit('fechar')">
    <h2 class="titulo">Filtros</h2>

    <div class="secoes">
      <section v-for="s in SECOES" :key="s.id" class="fs-secao" :class="{ aberta: abertos.has(s.id) }">
        <button class="fs-topo" :aria-expanded="abertos.has(s.id)" @click="alternarSecao(s.id)">
          <span class="fs-titulo">{{ s.titulo }}</span>
          <span class="fs-resumo" :class="{ ativo: resumo(s.id) !== 'Qualquer' }">{{ resumo(s.id) }}</span>
          <IconeApp nome="seta-baixo" class="seta" />
        </button>

        <div v-show="abertos.has(s.id)" class="fs-corpo">
          <!-- FORMATO DE TV — classificação editorial exclusiva do Brasil -->
          <template v-if="s.id === 'formatoTv'">
            <div v-if="sessao.tipoConteudo === 'serie'" class="opcoes">
              <button
                v-for="f in TV_FORMATOS_BR"
                :key="f.id"
                class="opcao"
                :class="{ marcada: sessao.formatoTv === f.id }"
                :aria-pressed="sessao.formatoTv === f.id"
                @click="sessao.formatoTv = f.id"
              >
                {{ f.rotulo }}
              </button>
            </div>
            <p v-else class="ajuda">Selecione TV no topo para escolher o formato.</p>
            <p v-if="sessao.tipoConteudo === 'serie'" class="ajuda">Novelas e doramas usam a classificação editorial brasileira sobre os metadados do TMDB.</p>
          </template>

          <!-- ESTILO DE DESCOBERTA -->
          <template v-else-if="s.id === 'rapido'">
            <div class="opcoes">
              <button
                v-for="f in FILTROS_RAPIDOS"
                :key="f.id"
                class="opcao"
                :class="{ marcada: sessao.filtroRapido === f.id }"
                :aria-pressed="sessao.filtroRapido === f.id"
                @click="sessao.filtroRapido = f.id"
              >
                {{ f.rotulo }}
              </button>
            </div>
            <p class="ajuda">Escolha como os títulos devem ser priorizados. A opção Sugestão não força nenhum gênero.</p>
          </template>

          <!-- ANO -->
          <template v-if="s.id === 'ano'">
            <div class="valores">
              <span>{{ rascunho.anoMin }}</span>
              <span>{{ rascunho.anoMax }}</span>
            </div>
            <FaixaDupla
              v-model="faixaAno"
              :min="ANO_INICIAL"
              :max="anoAtual"
              rotulo-inicio="Ano inicial"
              rotulo-fim="Ano final"
            />
          </template>

          <!-- NOTA -->
          <template v-else-if="s.id === 'nota'">
            <div class="valores">
              <span>★ {{ formatarNota(rascunho.notaMin) }}</span>
              <span>★ {{ formatarNota(rascunho.notaMax) }}</span>
            </div>
            <FaixaDupla v-model="faixaNota" :min="0" :max="10" :passo="0.5" rotulo-inicio="Nota mínima" rotulo-fim="Nota máxima" />
            <p class="ajuda">Nota média do TMDB. Sem esse filtro, a Sessão já evita títulos abaixo de 6.2.</p>
          </template>

          <!-- GÊNERO -->
          <template v-else-if="s.id === 'genero'">
            <div class="opcoes">
              <button
                v-for="g in CATALOGO_GENEROS"
                :key="g.id"
                class="opcao"
                :class="{ marcada: rascunho.generos.includes(g.id) }"
                :aria-pressed="rascunho.generos.includes(g.id)"
                @click="alternarNaLista('generos', g.id)"
              >
                {{ g.nome }}
              </button>
            </div>
            <p class="ajuda">Os gêneros marcados substituem o gênero do dia.</p>
          </template>

          <!-- CLASSIFICAÇÃO ETÁRIA -->
          <template v-else>
            <div class="opcoes">
              <button
                v-for="c in CLASSIFICACOES_ETARIAS"
                :key="c.id"
                class="opcao classificacao"
                :class="{ marcada: rascunho.classificacoes.includes(c.id) }"
                :aria-pressed="rascunho.classificacoes.includes(c.id)"
                :aria-label="`${c.rotulo}, ${c.idade}`"
                @click="alternarNaLista('classificacoes', c.id)"
              >
                <strong>{{ c.rotulo }}</strong>
                <small>{{ c.idade }}</small>
              </button>
            </div>
            <p class="ajuda">
              Classificação americana, que cobre mais títulos. Nas séries vale o equivalente da TV (ex.: PG-13 = TV-14).
            </p>
          </template>
        </div>
      </section>
    </div>

    <!-- barra fixa no fim da folha -->
    <div class="rodape">
      <button class="limpar btn medium gray-line" :disabled="!temAlgo" @click="limparTudo">Limpar tudo</button>
      <button class="btn primary medium aplicar radius-md" @click="aplicar">Aplicar</button>
    </div>
  </ModalBase>
</template>

<style scoped>
.titulo {
  font-family: var(--display);
font-size: 24px;
margin: 8px 0 16px;
  text-align: center;
}
.secoes {
  display: flex;
  flex-direction: column;
gap: 8px;
}
.fs-secao {
border-radius: 16px;
  border: 1px solid rgba(var(--cream-rgb), 0.08);
  background: rgba(var(--cream-rgb), 0.03);
  transition: border-color 0.15s;
}
.fs-secao.aberta {
  border-color: rgba(var(--cream-rgb), 0.16);
}
.fs-topo {
  display: flex;
  align-items: center;
gap: 8px;
  width: 100%;
padding: 16px 16px;
  border: 0;
  background: none;
  color: var(--cream);
  font-family: var(--ui);
  text-align: left;
  cursor: pointer;
}
.fs-titulo {
  flex: 1;
font-size: 12px;
  font-weight: 700;
}
.fs-resumo {
font-size: 12px;
  color: var(--muted);
  white-space: nowrap;
}
.fs-resumo.ativo {
  color: var(--gold);
  font-weight: 700;
}
.seta {
  width: 18px;
  height: 18px;
  flex: 0 0 auto;
  fill: none;
  stroke: var(--muted);
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
  transition: transform 0.2s;
}
.fs-secao.aberta .seta {
  transform: rotate(180deg);
}
.fs-corpo {
padding: 0 16px 16px;
}
.valores {
  display: flex;
  justify-content: space-between;
margin-bottom: 4px;
font-size: 12px;
  font-weight: 700;
  color: var(--cream);
}
.ajuda {
margin: 8px 0 0;
font-size: 12px;
  line-height: 1.5;
  color: var(--muted);
}
.opcoes {
  display: flex;
  flex-wrap: wrap;
gap: 8px;
}
.opcao {
padding: 8px 16px;
  border-radius: 999px;
  border: 1px solid rgba(var(--cream-rgb), 0.16);
  background: none;
  color: var(--muted);
  font-family: var(--ui);
font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s, color 0.15s, border-color 0.15s;
}
.opcao.marcada {
  background: var(--gold);
  border-color: var(--gold);
  color: var(--sobre-destaque);
}
/* classificação: código americano em cima, idade embaixo */
.opcao.classificacao {
  display: inline-flex;
  flex-direction: column;
  align-items: center;
gap: 4px;
  min-width: 62px;
padding: 8px 8px;
border-radius: 8px;
}
.opcao.classificacao strong {
font-size: 12px;
  font-weight: 800;
}
.opcao.classificacao small {
font-size: 12px;
  font-weight: 600;
  opacity: 0.75;
}
/* barra fixa com as ações */
.rodape {
  position: sticky;
bottom: calc(-32px - env(safe-area-inset-bottom));
  display: flex;
  align-items: center;
gap: 16px;
margin: 16px -24px calc(-32px - env(safe-area-inset-bottom));
padding: 16px 24px calc(16px + env(safe-area-inset-bottom));
  background: var(--ink);
  border-top: 1px solid rgba(var(--cream-rgb), 0.08);
}
.limpar {
  flex: 1;
padding: 16px 8px;
  border-radius: 999px;
  border: 1px solid rgba(var(--cream-rgb), 0.22);
  background: none;
  color: var(--cream);
  font-family: var(--ui);
font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  cursor: pointer;
}
.limpar:disabled {
  opacity: 0.4;
  pointer-events: none;
}
.aplicar {
  flex: 1.4;
  text-align: center;
}
</style>
