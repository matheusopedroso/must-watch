<script setup>
/*
 * Aba Elenco do título: principais × demais, busca (ator, personagem ou dublador),
 * cobertura da dublagem e as ações de dublagem do admin. Os modais continuam na página:
 * aqui só se avisa o que abrir (emits).
 */
import { computed, ref, watch } from 'vue'
import { useDublagensStore } from '@/stores/dublagens'
import { usePessoasStore } from '@/stores/pessoas'
import { normalizarBusca } from '@/composables/useListaPesquisavel'
import CartaoPessoa from '@/components/CartaoPessoa.vue'

const props = defineProps({
  midia: { type: Object, required: true },
  ehAdmin: { type: Boolean, default: false },
  podeSugerir: { type: Boolean, default: false },
  situacaoAuto: { type: Object, default: null },     // importação automática da wiki (admin)
  apagandoDublagem: { type: Boolean, default: false },
})
const emit = defineEmits([
  'abrir-ator', 'ver-dubladores', 'editar-dubladores', 'sugerir', 'episodios',
  'importar', 'estudios-lote', 'apagar', 'auto-importar',
])

const dublagens = useDublagensStore()
const pessoasStore = usePessoasStore()

const rotuloDirecao = computed(() => (props.midia.tipo === 'serie' ? 'Criação' : 'Direção'))
const dubladoresDe = (p) => dublagens.dubladoresDe(props.midia.chave, p?.id)
const fonteDublagem = computed(() => dublagens.fonteDe(props.midia.chave))
// quem vem sem foto do TMDB usa a do complemento local
const comFotoLocal = (p) => {
  const foto = pessoasStore.fotoFinal(p.id, p.foto)
  return foto === p.foto ? p : { ...p, foto }
}

/* principais × demais (os demais só são renderizados ao clicar) */
const abaElenco = ref('principais')
const qtdSecundario = ref(20)
const elencoSecundario = computed(() => props.midia.elencoSecundario || [])
const restanteSecundario = computed(() => Math.max(0, elencoSecundario.value.length - qtdSecundario.value))

// quantos já têm dublador (sem consulta: usa a dublagem já carregada)
const coberturaElenco = computed(() => {
  const lista = [...(props.midia.elenco || []), ...elencoSecundario.value]
  return { com: lista.filter((p) => dubladoresDe(p).length).length, total: lista.length }
})

/* busca nas duas listas ao mesmo tempo: ator, personagem ou dublador */
const buscaElenco = ref('')
const termoElenco = computed(() => normalizarBusca(buscaElenco.value))
const buscandoElenco = computed(() => termoElenco.value.length >= 2)
const resultadosElenco = computed(() => (!buscandoElenco.value ? [] : [...(props.midia.elenco || []), ...elencoSecundario.value]
  .filter((p) => [p.nome, p.personagem, ...dubladoresDe(p).map((d) => d.nome)].some((t) => normalizarBusca(t).includes(termoElenco.value)))))

const elencoAtual = computed(() => {
  if (buscandoElenco.value) return resultadosElenco.value
  return abaElenco.value === 'demais' ? elencoSecundario.value.slice(0, qtdSecundario.value) : props.midia.elenco || []
})
const totalAbaElenco = computed(() => {
  if (buscandoElenco.value) return resultadosElenco.value.length
  return abaElenco.value === 'demais' ? elencoSecundario.value.length : (props.midia.elenco?.length || 0)
})

// fotos do complemento local para os cartões exibidos
watch(elencoAtual, (lista) => {
  const ids = (lista || []).map((p) => p.id).filter(Boolean)
  if (ids.length) pessoasStore.carregarVarios(ids)
}, { immediate: true })
</script>

<template>
  <section class="painel">
    <!-- filmes: a direção já aparece em "Sobre o título"; séries mostram a criação aqui -->
    <p v-if="midia.tipo === 'serie' && midia.direcao.length" class="direcao">
      {{ rotuloDirecao }}: <b>{{ midia.direcao.join(', ') }}</b>
    </p>

    <div v-if="midia.elenco.length" class="elenco-secao">
      <div class="elenco-cabecalho">
        <div>
          <div class="section-kicker">{{ midia.tipo === 'serie' ? 'Pessoas na série' : 'Pessoas no filme' }}</div>
          <h2>{{ totalAbaElenco }} {{ buscandoElenco ? (totalAbaElenco === 1 ? 'resultado' : 'resultados') : 'nomes' }}</h2>
          <small v-if="coberturaElenco.com" class="cobertura-elenco">
            {{ coberturaElenco.com }} de {{ coberturaElenco.total }} com dublador
          </small>
        </div>
        <button
          v-if="ehAdmin"
          class="importar-dublagem"
          type="button"
          title="Importar dublagem (wiki ou ficha colada)"
          aria-label="Importar dublagem"
          @click="emit('importar')"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14" /></svg>
          <span class="rotulo-acao">Importar dublagem</span>
        </button>
        <button
          v-if="ehAdmin && dublagens.temDublagem(midia.chave)"
          class="importar-dublagem"
          type="button"
          title="Definir o estúdio de vários dubladores de uma vez"
          aria-label="Estúdios em lote"
          @click="emit('estudios-lote')"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h16" /><path d="M6 20V10l6-5 6 5v10" /><path d="M10 20v-5h4v5" /></svg>
          <span class="rotulo-acao">Estúdios em lote</span>
        </button>
        <button
          v-if="ehAdmin && dublagens.temDublagem(midia.chave)"
          class="importar-dublagem apagar-dublagem"
          type="button"
          :disabled="apagandoDublagem"
          title="Apagar toda a dublagem deste título (e os dados importados)"
          aria-label="Apagar dublagem"
          @click="emit('apagar')"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>
          <span class="rotulo-acao">{{ apagandoDublagem ? 'Apagando…' : 'Apagar dublagem' }}</span>
        </button>
      </div>

      <p v-if="ehAdmin && situacaoAuto" class="auto-dublagem" :class="situacaoAuto.tipo">
        <span v-if="situacaoAuto.tipo === 'buscando'" class="giro auto-giro" aria-hidden="true"></span>
        <span class="auto-texto">{{ situacaoAuto.texto }}</span>
        <button
          v-if="situacaoAuto.tipo === 'erro' || situacaoAuto.tipo === 'aviso' || situacaoAuto.tipo === 'pendente'"
          class="auto-tentar"
          type="button"
          @click="emit('auto-importar')"
        >Tentar agora</button>
      </p>

      <div class="busca-elenco">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <input
          v-model="buscaElenco"
          type="search"
          placeholder="Buscar ator, personagem ou dublador"
          aria-label="Buscar no elenco"
          autocomplete="off"
        />
        <button v-if="buscaElenco" type="button" aria-label="Limpar busca" title="Limpar" @click="buscaElenco = ''">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
        </button>
      </div>

      <div v-if="elencoSecundario.length && !buscandoElenco" class="elenco-abas" role="tablist" aria-label="Categorias do elenco">
        <button
          class="elenco-aba"
          :class="{ ativa: abaElenco === 'principais' }"
          type="button"
          role="tab"
          :aria-selected="abaElenco === 'principais'"
          @click="abaElenco = 'principais'"
        >Principais <span>{{ midia.elenco.length }}</span></button>
        <button
          class="elenco-aba"
          :class="{ ativa: abaElenco === 'demais' }"
          type="button"
          role="tab"
          :aria-selected="abaElenco === 'demais'"
          @click="abaElenco = 'demais'"
        >Demais atores <span>{{ elencoSecundario.length }}</span></button>
      </div>

      <div class="elenco">
        <CartaoPessoa
          v-for="p in elencoAtual"
          :key="`${abaElenco}-${p.id || p.nome + p.personagem}`"
          :pessoa="comFotoLocal(p)"
          :dubladores="dubladoresDe(p)"
          :pode-editar="ehAdmin"
          :pode-sugerir="podeSugerir"
          @abrir="emit('abrir-ator', $event)"
          @ver-dubladores="emit('ver-dubladores', $event)"
          @editar-dubladores="emit('editar-dubladores', $event)"
          @sugerir="emit('sugerir', $event)"
        >
          <template #extra>
            <button
              v-if="midia.tipo === 'serie' && p.episodios"
              class="pessoa-extra"
              type="button"
              @click.stop="emit('episodios', p)"
            >
              {{ p.episodios }} {{ p.episodios === 1 ? 'episódio' : 'episódios' }}
            </button>
          </template>
        </CartaoPessoa>
      </div>

      <p v-if="fonteDublagem" class="fonte-dublagem">
        Dados de dublagem:
        <a :href="fonteDublagem.url" target="_blank" rel="noopener">{{ fonteDublagem.nome }}</a>
        (CC BY-SA)
      </p>

      <p v-if="buscandoElenco && !resultadosElenco.length" class="vazio">
        Ninguém no elenco com “{{ buscaElenco.trim() }}”.
      </p>

      <div v-if="!buscandoElenco && abaElenco === 'demais' && restanteSecundario" class="elenco-mais-wrap">
        <button class="btn secondary radius-md medium" type="button" @click="qtdSecundario += 20">
          Carregar mais ({{ Math.min(20, restanteSecundario) }})
        </button>
      </div>
    </div>
    <p v-else class="vazio">Elenco não disponível.</p>
  </section>
</template>

<style scoped>
.vazio { margin: 12px 0 0; }
.direcao { color: var(--muted); font-size: 13px; margin: 0 0 18px; }
.direcao b { color: var(--cream); }
.elenco-secao { margin-top: 6px; }
.elenco-cabecalho { display: flex; flex-wrap: wrap; align-items: end; gap: 8px 12px; margin-bottom: 16px; }
.elenco-cabecalho > div:first-child { margin-right: auto; }
.cobertura-elenco { display: block; margin-top: 2px; color: var(--teal); font-family: var(--ui); font-size: 11.5px; font-weight: 700; }
.apagar-dublagem:hover:not(:disabled) { color: #d98a78 !important; border-color: rgba(217, 138, 120, 0.6) !important; }
.apagar-dublagem:hover:not(:disabled) svg { stroke: #d98a78; }
.importar-dublagem {
  display: inline-flex; align-items: center; gap: 6px; flex: 0 0 auto;
  padding: 8px 14px; border-radius: 999px; border: 1px solid rgba(232, 184, 75, 0.45);
  background: rgba(232, 184, 75, 0.06); color: var(--gold);
  font-family: var(--ui); font-size: 11px; font-weight: 800; letter-spacing: 0.06em; text-transform: uppercase; cursor: pointer;
}
.importar-dublagem:hover { background: rgba(232, 184, 75, 0.14); }
.importar-dublagem svg { width: 14px; height: 14px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.auto-dublagem {
  display: flex; align-items: center; gap: 8px; margin: -4px 0 14px; padding: 8px 12px;
  border-radius: 12px; border: 1px solid rgba(244, 237, 224, 0.1); background: rgba(244, 237, 224, 0.03);
  color: var(--muted); font-size: 11.5px; line-height: 1.4;
}
.auto-dublagem.ok { border-color: rgba(111, 168, 160, 0.4); color: var(--teal); }
.auto-dublagem.buscando { border-color: rgba(232, 184, 75, 0.4); color: var(--gold); }
.auto-dublagem.aviso { border-color: rgba(232, 184, 75, 0.3); }
.auto-dublagem.erro { border-color: rgba(217, 138, 120, 0.45); color: #d98a78; }
.auto-texto { flex: 1; min-width: 0; }
.auto-tentar {
  flex: 0 0 auto; padding: 5px 10px; border-radius: 999px; border: 1px solid currentColor;
  background: none; color: inherit; font-family: var(--ui); font-size: 10.5px; font-weight: 700; cursor: pointer;
}
.auto-tentar:hover { background: rgba(244, 237, 224, 0.06); }
.auto-giro { --giro-tamanho: 12px; }
.fonte-dublagem { margin: 14px 2px 0; color: var(--muted); font-size: 11px; }
.fonte-dublagem a { color: var(--gold); }
.elenco-cabecalho h2 { margin: 4px 0 0; font-family: var(--display); font-size: 1.55rem; line-height: 1.05; }
.elenco { display: grid; gap: 10px; }
.busca-elenco {
  display: flex; align-items: center; gap: 8px; margin-bottom: 12px; padding: 0 6px 0 14px;
  border: 1px solid rgba(244, 237, 224, 0.12); border-radius: 999px; background: rgba(244, 237, 224, 0.04);
}
.busca-elenco:focus-within { border-color: rgba(232, 184, 75, 0.55); }
.busca-elenco svg {
  width: 15px; height: 15px; flex: 0 0 auto; fill: none; stroke: var(--muted);
  stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round;
}
.busca-elenco input {
  flex: 1; min-width: 0; padding: 11px 0; border: 0; outline: none; background: none;
  color: var(--cream); font-family: var(--ui); font-size: 13px;
}
.busca-elenco input::-webkit-search-cancel-button { display: none; }
.busca-elenco button {
  display: grid; place-items: center; width: 28px; height: 28px; padding: 0;
  border: 0; border-radius: 50%; background: none; cursor: pointer;
}
.busca-elenco button:hover svg { stroke: var(--cream); }
.elenco-abas { display: flex; gap: 8px; margin-bottom: 14px; overflow-x: auto; scrollbar-width: none; }
.elenco-abas::-webkit-scrollbar { display: none; }
.elenco-aba {
  flex: 0 0 auto; min-height: 40px; padding: 8px 16px;
  border: 1px solid rgba(244,237,224,0.1); border-radius: 999px;
  background: rgba(244,237,224,0.035); color: var(--muted);
  font: inherit; font-size: 12px; font-weight: 800; letter-spacing: 0.04em;
  cursor: pointer; white-space: nowrap;
}
.elenco-aba span { margin-left: 4px; opacity: 0.72; }
.elenco-aba:hover { background: rgba(244,237,224,0.07); color: var(--cream); }
.elenco-aba.ativa { color: var(--cream); border-color: rgba(232,184,75,0.42); background: rgba(232,184,75,0.1); }
.elenco-mais-wrap { display: flex; justify-content: center; margin-top: 18px; }
@media (max-width: 760px) {
  .elenco { grid-template-columns: 1fr; }
}
</style>
