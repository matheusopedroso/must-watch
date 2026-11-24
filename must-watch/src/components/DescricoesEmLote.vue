<script setup>
/*
 * Admin → Dubladores: gerar biografias em lote com os trabalhos cadastrados.
 * "Listar" lê o índice da Busca (já no aparelho) e pessoas/ (a biografia de hoje); as obras de cada
 * dublador só são lidas para os que aparecem na tela, 30 por vez (1 leitura cada) — antes, a coleção
 * dubladores/ inteira a cada "Listar". Textos montados no navegador, prévia com seleção e gravação
 * em lote. Biografias escritas à mão nunca entram. As listas: utils/listasAdminDubladores.js.
 */
import EstadoVazio from '@/components/EstadoVazio.vue'
import Carregando from '@/components/Carregando.vue'
import { computed, ref, watch } from 'vue'
import { carregarObrasParaDescricao, listarDubladoresParaDescricao, salvarBiografiasEmLote } from '@/repositorios/pessoas'
import { descricaoDublador } from '@/utils/gerarDescricao'
import { entraNaDescricao } from '@/utils/listasAdminDubladores'
import { numero } from '@/utils/numeros'
import { useDubladoresStore } from '@/stores/dubladores'
import { useUiStore } from '@/stores/ui'

const ui = useUiStore()
const dubladores = useDubladoresStore()
const POR_VEZ = 30
const todos = ref(null) // null = ainda não listou
const listando = ref(false)
const gravando = ref(false)
const marcados = ref(new Set())
const mostrar = ref(POR_VEZ)
const obrasDe = ref({}) // id → obras (só de quem já apareceu na tela)
const lendoObras = ref(false)
const leituras = ref(0) // documentos de dubladores/ lidos nesta lista

// filtros: quem recebe texto
const semBiografia = ref(true)  // sem biografia própria
const daWiki = ref(true)         // biografia que veio da wiki (troca por texto próprio)
const gerada = ref(false)        // já gerada antes (atualiza com os trabalhos novos)
const comTmdb = ref(false)       // inclui quem tem TMDB (o texto passa a valer no lugar do TMDB)

const filtrados = computed(() => {
  const filtros = { semBiografia: semBiografia.value, daWiki: daWiki.value, gerada: gerada.value, comTmdb: comTmdb.value }
  return (todos.value || []).filter((d) => entraNaDescricao(d, filtros))
})
const naTela = computed(() => filtrados.value.slice(0, mostrar.value))

// com as obras lidas: o texto novo; some quem não tem o que mudar
const textos = computed(() => {
  const saida = {}
  for (const d of naTela.value) {
    const obras = obrasDe.value[d.id]
    if (obras) saida[d.id] = descricaoDublador(d.nome, obras)
  }
  return saida
})
const prontos = computed(() => naTela.value
  .filter((d) => textos.value[d.id] && textos.value[d.id] !== d.biografia)
  .map((d) => ({ ...d, texto: textos.value[d.id] })))
const aguardando = computed(() => naTela.value.filter((d) => !obrasDe.value[d.id]).length)
const selecionados = computed(() => prontos.value.filter((d) => marcados.value.has(d.id)))

// lê as obras de quem entrou na tela e ainda não foi lido (marca os prontos, como antes)
async function lerObrasDaTela() {
  const faltam = naTela.value.map((d) => d.id).filter((id) => !obrasDe.value[id])
  if (!faltam.length || lendoObras.value) return
  lendoObras.value = true
  try {
    const lidas = await carregarObrasParaDescricao(faltam)
    leituras.value += faltam.length
    obrasDe.value = { ...obrasDe.value, ...Object.fromEntries(faltam.map((id) => [id, lidas?.[id] || []])) }
    const novo = new Set(marcados.value)
    for (const d of prontos.value) if (faltam.includes(d.id)) novo.add(d.id)
    marcados.value = novo
  } catch (e) {
    ui.avisar(`Não foi possível ler as obras (${e?.message || e})`)
    return // sem tentar de novo sozinho: o próximo "Mostrar mais" ou "Listar" tenta
  } finally {
    lendoObras.value = false
  }
  // a tela mudou enquanto lia (filtro, "Mostrar mais"): lê o que entrou
  if (naTela.value.some((d) => !obrasDe.value[d.id])) lerObrasDaTela()
}
watch(naTela, lerObrasDaTela)

async function listar() {
  if (listando.value) return
  listando.value = true
  try {
    // o índice da Busca diz quem é dublador e quantas obras tem (normalmente já está no aparelho)
    todos.value = await listarDubladoresParaDescricao(await dubladores.carregar())
    obrasDe.value = {}
    marcados.value = new Set()
    leituras.value = 0
    mostrar.value = POR_VEZ
  } catch (e) {
    ui.avisar(`Não foi possível listar (${e?.message || e})`)
  } finally {
    listando.value = false
  }
}

function alternar(id) {
  const novo = new Set(marcados.value)
  if (novo.has(id)) novo.delete(id)
  else novo.add(id)
  marcados.value = novo
}
const marcarTodos = (sim) => { marcados.value = new Set(sim ? prontos.value.map((d) => d.id) : []) }

async function aplicar() {
  const itens = selecionados.value
  if (!itens.length || gravando.value) return
  if (!(await ui.confirmar({
    grupo: 'Biografias',
    titulo: `Gerar a biografia de ${itens.length} ${itens.length === 1 ? 'dublador' : 'dubladores'}?`,
    mensagem: 'O texto é montado com os trabalhos cadastrados e passa a valer na página de cada um. Biografias escritas à mão não entram.',
    confirmar: 'Gerar',
  }))) return
  gravando.value = true
  try {
    const total = await salvarBiografiasEmLote(itens.map((d) => ({ id: d.id, texto: d.texto })))
    const feitos = new Map(itens.map((d) => [d.id, d.texto]))
    todos.value = todos.value.map((d) => (feitos.has(d.id) ? { ...d, biografia: feitos.get(d.id), origemBiografia: 'gerada' } : d))
    ui.avisar(`${total} biografias geradas ✓`)
  } catch (e) {
    ui.avisar(`Não foi possível gravar (${e?.message || e})`)
  } finally {
    gravando.value = false
  }
}

const rotuloAtual = (d) => (!d.biografia ? 'sem biografia' : d.origemBiografia === 'wiki' ? 'texto da wiki' : d.origemBiografia === 'wikipedia' ? 'texto da Wikipédia' : 'gerada antes')
</script>

<template>
  <section class="cartao">
    <h2>Gerar biografias em lote</h2>
    <p class="texto">
      Monta a biografia com os trabalhos cadastrados (atores, títulos e estúdios), sem números e sem citar o app.
      Biografias escritas à mão nunca são trocadas. As obras são lidas só de quem aparece na lista, {{ POR_VEZ }} por vez.
    </p>

    <div class="filtros d-flex flex-wrap gap-sx m-b-default txt-color-muted">
      <label class="d-flex align-center gap-sx"><input v-model="semBiografia" type="checkbox" /> Sem biografia</label>
      <label class="d-flex align-center gap-sx"><input v-model="daWiki" type="checkbox" /> Com texto da wiki</label>
      <label class="d-flex align-center gap-sx"><input v-model="gerada" type="checkbox" /> Gerada antes (atualizar)</label>
      <label class="d-flex align-center gap-sx"><input v-model="comTmdb" type="checkbox" /> Incluir quem tem TMDB</label>
    </div>

    <div class="d-flex gap-sx">
      <button class="btn-secundario" type="button" :disabled="listando || gravando" @click="listar">
        {{ listando ? 'Listando…' : todos ? 'Listar de novo' : 'Listar' }}
      </button>
      <button v-if="selecionados.length" class="btn-principal" type="button" :aria-busy="gravando" :disabled="gravando" @click="aplicar">
        {{ gravando ? 'Gravando…' : `Gerar ${selecionados.length}` }}
      </button>
    </div>

    <template v-if="todos">
      <div class="topo d-flex justify-between align-center gap-sx m-t-default m-b-sx txt-color-muted">
        <span>
          {{ selecionados.length }} de {{ prontos.length }} prontos · {{ numero(filtrados.length) }} com esses filtros
          <template v-if="leituras"> · {{ numero(leituras) }} {{ leituras === 1 ? 'leitura' : 'leituras' }}</template>
        </span>
        <span class="d-flex gap-sx">
          <button class="pilula" type="button" @click="marcarTodos(true)">Todos</button>
          <button class="pilula" type="button" @click="marcarTodos(false)">Nenhum</button>
        </span>
      </div>
      <EstadoVazio v-if="!filtrados.length" compacto texto="Ninguém para gerar com esses filtros." />
      <template v-else>
        <ul class="lista d-grid gap-sx m-0 p-0">
          <li v-for="d in prontos" :key="d.id" class="item p-sx radius-sx" :class="{ marcado: marcados.has(d.id) }">
            <label class="linha d-flex align-center gap-sx">
              <input type="checkbox" :checked="marcados.has(d.id)" @change="alternar(d.id)" />
              <strong>{{ d.nome }}</strong>
              <span class="selo-atual txt-color-muted">{{ rotuloAtual(d) }}</span>
            </label>
            <p class="previa txt-color-muted">{{ d.texto }}</p>
          </li>
        </ul>
        <Carregando v-if="aguardando" em-linha :texto="`Lendo as obras de ${aguardando}…`" />
        <EstadoVazio v-else-if="!prontos.length" compacto texto="Nada a mudar nestes: veja os próximos." />
        <button v-if="filtrados.length > mostrar" class="btn-secundario m-t-sx" type="button" :disabled="lendoObras" @click="mostrar += POR_VEZ">
          Mostrar mais {{ Math.min(POR_VEZ, filtrados.length - mostrar) }} ({{ numero(filtrados.length - mostrar) }} restantes)
        </button>
      </template>
    </template>
  </section>
</template>

<style scoped>
.filtros { font-size: 0.7812rem; column-gap: 16px; }
.filtros label, .linha { cursor: pointer; }
.topo { font-size: 0.75rem; }
.lista { list-style: none; max-height: 60vh; overflow-y: auto; }
.item { background: rgba(var(--cream-rgb), 0.03); border: 1px solid rgba(var(--cream-rgb), 0.07); }
.item.marcado { border-color: rgba(var(--selecao-rgb), 0.4); }
.linha strong { font-size: 0.8125rem; }
.selo-atual { margin-left: auto; font-size: var(--texto-min); text-transform: uppercase; letter-spacing: 0.08em; }
.previa { margin: 8px 0 0 24px; font-size: 0.75rem; line-height: 1.55; }
</style>
