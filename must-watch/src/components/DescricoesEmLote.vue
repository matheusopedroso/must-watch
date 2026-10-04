<script setup>
/*
 * Admin → Dubladores: gerar biografias em lote com os trabalhos cadastrados.
 * 1 leitura dos índices (dubladores + pessoas), textos montados no navegador,
 * prévia com seleção e gravação em lote. Biografias escritas à mão nunca entram.
 */
import { computed, ref } from 'vue'
import { listarDubladoresParaDescricaoFirebase, salvarBiografiasEmLoteFirebase } from '@/services/firebase'
import { descricaoDublador } from '@/utils/gerarDescricao'
import { useUiStore } from '@/stores/ui'

const ui = useUiStore()
const todos = ref(null) // null = ainda não listou
const listando = ref(false)
const gravando = ref(false)
const marcados = ref(new Set())
const mostrar = ref(30)

// filtros: quem recebe texto
const semBiografia = ref(true)  // sem biografia própria
const daWiki = ref(true)         // biografia que veio da wiki (troca por texto próprio)
const gerada = ref(false)        // já gerada antes (atualiza com os trabalhos novos)
const comTmdb = ref(false)       // inclui quem tem TMDB (o texto passa a valer no lugar do TMDB)

const candidatos = computed(() => (todos.value || [])
  .filter((d) => comTmdb.value || d.local)
  .filter((d) => {
    if (!d.biografia) return semBiografia.value
    if (d.origemBiografia === 'wiki') return daWiki.value
    if (d.origemBiografia === 'gerada') return gerada.value
    return false // manual ou sem origem conhecida: nunca sobrescreve
  })
  .map((d) => ({ ...d, texto: descricaoDublador(d.nome, d.obras) }))
  .filter((d) => d.texto && d.texto !== d.biografia)
  .sort((a, b) => b.obras.length - a.obras.length))

const selecionados = computed(() => candidatos.value.filter((d) => marcados.value.has(d.id)))

async function listar() {
  if (listando.value) return
  listando.value = true
  try {
    todos.value = await listarDubladoresParaDescricaoFirebase()
    marcados.value = new Set(candidatos.value.map((d) => d.id))
    mostrar.value = 30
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
const marcarTodos = (sim) => { marcados.value = new Set(sim ? candidatos.value.map((d) => d.id) : []) }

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
    const total = await salvarBiografiasEmLoteFirebase(itens.map((d) => ({ id: d.id, texto: d.texto })))
    const feitos = new Set(itens.map((d) => d.id))
    todos.value = todos.value.map((d) => (feitos.has(d.id)
      ? { ...d, biografia: candidatos.value.find((c) => c.id === d.id)?.texto || d.biografia, origemBiografia: 'gerada' }
      : d))
    ui.avisar(`${total} biografias geradas ✓`)
  } catch (e) {
    ui.avisar(`Não foi possível gravar (${e?.message || e})`)
  } finally {
    gravando.value = false
  }
}

const rotuloAtual = (d) => (!d.biografia ? 'sem biografia' : d.origemBiografia === 'wiki' ? 'texto da wiki' : 'gerada antes')
</script>

<template>
  <section class="cartao">
    <h2>Gerar biografias em lote</h2>
    <p class="texto">
      Monta a biografia com os trabalhos cadastrados (atores, títulos e estúdios), sem números e sem citar o app.
      Biografias escritas à mão nunca são trocadas. Lê os índices uma vez; os textos são montados aqui.
    </p>

    <div class="filtros">
      <label><input v-model="semBiografia" type="checkbox" /> Sem biografia</label>
      <label><input v-model="daWiki" type="checkbox" /> Com texto da wiki</label>
      <label><input v-model="gerada" type="checkbox" /> Gerada antes (atualizar)</label>
      <label><input v-model="comTmdb" type="checkbox" /> Incluir quem tem TMDB</label>
    </div>

    <div class="acoes">
      <button class="btn-secundario" type="button" :disabled="listando || gravando" @click="listar">
        {{ listando ? 'Listando…' : todos ? 'Listar de novo' : 'Listar' }}
      </button>
      <button v-if="selecionados.length" class="btn-principal" type="button" :disabled="gravando" @click="aplicar">
        {{ gravando ? 'Gravando…' : `Gerar ${selecionados.length}` }}
      </button>
    </div>

    <template v-if="todos">
      <div class="topo">
        <span>{{ selecionados.length }} de {{ candidatos.length }} selecionados</span>
        <span class="atalhos">
          <button type="button" @click="marcarTodos(true)">Todos</button>
          <button type="button" @click="marcarTodos(false)">Nenhum</button>
        </span>
      </div>
      <p v-if="!candidatos.length" class="texto">Ninguém para gerar com esses filtros.</p>
      <ul v-else class="lista">
        <li v-for="d in candidatos.slice(0, mostrar)" :key="d.id" class="item" :class="{ marcado: marcados.has(d.id) }">
          <label class="linha">
            <input type="checkbox" :checked="marcados.has(d.id)" @change="alternar(d.id)" />
            <strong>{{ d.nome }}</strong>
            <span class="selo-atual">{{ rotuloAtual(d) }}</span>
          </label>
          <p class="previa">{{ d.texto }}</p>
        </li>
      </ul>
      <button v-if="candidatos.length > mostrar" class="btn-secundario mais" type="button" @click="mostrar += 30">
        Mostrar mais ({{ candidatos.length - mostrar }})
      </button>
    </template>
  </section>
</template>

<style scoped>
.filtros { display: flex; flex-wrap: wrap; gap: 8px 16px; margin-bottom: 12px; font-size: 12.5px; color: var(--muted); }
.filtros label { display: inline-flex; align-items: center; gap: 6px; cursor: pointer; }
.filtros input, .linha input { accent-color: var(--gold); }
.acoes { display: flex; gap: 8px; }
.topo { display: flex; justify-content: space-between; align-items: center; margin: 14px 2px 8px; color: var(--muted); font-size: 12px; }
.atalhos { display: flex; gap: 6px; }
.atalhos button {
  padding: 4px 10px; border-radius: 999px; border: 1px solid rgba(244, 237, 224, 0.14); background: none;
  color: var(--muted); font-family: var(--ui); font-size: 11px; font-weight: 700; cursor: pointer;
}
.lista { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; max-height: 60vh; overflow-y: auto; }
.item { padding: 10px 12px; border-radius: 12px; background: rgba(244, 237, 224, 0.03); border: 1px solid rgba(244, 237, 224, 0.07); }
.item.marcado { border-color: rgba(232, 184, 75, 0.4); }
.linha { display: flex; align-items: center; gap: 8px; cursor: pointer; }
.linha strong { font-size: 13px; }
.selo-atual { margin-left: auto; color: var(--muted); font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.08em; }
.previa { margin: 6px 0 0 24px; color: var(--muted); font-size: 12px; line-height: 1.55; }
.mais { margin-top: 10px; }
</style>
