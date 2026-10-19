<script setup>
/*
 * Auditoria das dublagens (admin): o que a automação não conseguiu importar.
 *   Erros         — falhou (wiki fora do ar, gravação recusada…)
 *   Sem dublagem  — não achou página na wiki, página sem elenco de dublagem,
 *                   ou não achou o título no TMDB
 * Registros vêm da importação automática (ao abrir um título) e da em lote.
 * Quando o título é importado depois com sucesso, o registro some sozinho;
 * "Resolvido" apaga à mão (ex.: título que não tem dublagem mesmo).
 * Leitura: 50 por vez + contagem por grupo (consulta de contagem, barata).
 */
import { computed, onMounted, ref } from 'vue'
import { useAbaNaUrl } from '@/composables/useAbaNaUrl'
import { useUiStore } from '@/stores/ui'
import CoberturaDublagem from '@/components/CoberturaDublagem.vue'
import ConferirVinculosWiki from '@/components/admin/ConferirVinculosWiki.vue'
import PaginasAlteradasWiki from '@/components/admin/PaginasAlteradasWiki.vue'
import ParaConferir from '@/components/admin/ParaConferir.vue'
import IndiceBuscaDubladores from '@/components/IndiceBuscaDubladores.vue'
import SaudeDocumentos from '@/components/SaudeDocumentos.vue'
import { contarProblemasDublagemFirebase, listarProblemasDublagemFirebase, resolverProblemasDublagemFirebase } from '@/services/firebase/auditoria'

const ui = useUiStore()

const GRUPOS = [
  { id: 'erro', rotulo: 'Erros' },
  { id: 'sem-dublagem', rotulo: 'Sem dublagem' },
]
const MOTIVOS = {
  erro: 'Erro',
  'sem-pagina': 'Sem página na wiki',
  'sem-tabela': 'Página sem elenco de dublagem',
  'sem-correspondencia': 'Não casou com o TMDB',
}
const DICAS = {
  'sem-pagina': 'Nenhuma página da Dublagem Wiki foi encontrada para este título.',
  'sem-tabela': 'A página existe, mas não tem a tabela de elenco com os dubladores.',
  'sem-correspondencia': 'A página foi lida, mas não deu para ligar com segurança ao título certo do TMDB (ou a nenhum ator do elenco).',
}

const grupo = useAbaNaUrl({ validas: GRUPOS.map((g) => g.id), padrao: 'erro' })
const totais = ref({ erro: null, 'sem-dublagem': null })
const itens = ref([])
const fim = ref(false)
const carregando = ref(false)
const busca = ref('')
const motivo = ref('todos')

async function carregar({ maisUm = false } = {}) {
  if (carregando.value) return
  carregando.value = true
  try {
    const depoisDe = maisUm ? itens.value[itens.value.length - 1]?.ultimaEm : null
    const pagina = await listarProblemasDublagemFirebase(grupo.value, { depoisDe })
    itens.value = maisUm ? [...itens.value, ...pagina.itens] : pagina.itens
    fim.value = pagina.fim
  } catch (erro) {
    ui.avisar(`Não foi possível carregar a auditoria (${erro?.message || erro})`)
  } finally {
    carregando.value = false
  }
}
async function atualizar() {
  motivo.value = 'todos'
  await Promise.all([carregar(), contarProblemasDublagemFirebase().then((t) => { totais.value = t })])
}
onMounted(atualizar)

function trocarGrupo(id) {
  if (id === grupo.value) return
  grupo.value = id
  itens.value = []
  fim.value = false
  motivo.value = 'todos'
  carregar()
}

const normalizar = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const motivosDoGrupo = computed(() => [...new Set(itens.value.map((i) => i.motivo))])
const visiveis = computed(() => {
  const termo = normalizar(busca.value.trim())
  return itens.value.filter((i) => (motivo.value === 'todos' || i.motivo === motivo.value)
    && (!termo || normalizar(`${i.titulo} ${i.pagina} ${i.chave} ${i.mensagem}`).includes(termo)))
})

async function resolver(item) {
  try {
    await resolverProblemasDublagemFirebase([item.id])
    itens.value = itens.value.filter((i) => i.id !== item.id)
    if (totais.value[grupo.value] != null) totais.value = { ...totais.value, [grupo.value]: Math.max(0, totais.value[grupo.value] - 1) }
  } catch (erro) {
    ui.avisar(`Não foi possível marcar como resolvido (${erro?.message || erro})`)
  }
}

async function resolverVisiveis() {
  const lista = visiveis.value
  if (!lista.length) return
  if (!(await ui.confirmar({
    grupo: 'Auditoria',
    titulo: `Marcar ${lista.length} como resolvidos?`,
    mensagem: 'Os registros saem da auditoria. Se o problema acontecer de novo, eles voltam.',
    confirmar: 'Marcar resolvidos',
  }))) return
  try {
    for (let i = 0; i < lista.length; i += 400) await resolverProblemasDublagemFirebase(lista.slice(i, i + 400).map((x) => x.id))
    const ids = new Set(lista.map((x) => x.id))
    itens.value = itens.value.filter((x) => !ids.has(x.id))
    contarProblemasDublagemFirebase().then((t) => { totais.value = t })
  } catch (erro) {
    ui.avisar(`Não foi possível marcar como resolvidos (${erro?.message || erro})`)
  }
}

// "filme:603" -> rota da página do título
const rotaDoTitulo = (chave) => {
  const [tipo, id] = String(chave || '').split(':')
  return tipo && id ? { name: 'detalhes', params: { tipo, id } } : null
}
const quando = (ms) => (ms ? new Date(ms).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '')
</script>

<template>
  <div class="lote">
    <section class="cartao">
      <h2>Auditoria das dublagens</h2>
      <p class="texto">
        O que a automação não conseguiu importar, da importação automática (ao abrir um título) e da em lote.
        Quando um título é importado com sucesso depois, ele sai daqui sozinho.
      </p>

      <div class="grupos" role="tablist" aria-label="Tipo de problema">
        <button
          v-for="g in GRUPOS"
          :key="g.id"
          class="grupo"
          :class="{ ativo: grupo === g.id }"
          type="button"
          role="tab"
          :aria-selected="grupo === g.id"
          @click="trocarGrupo(g.id)"
        >
          {{ g.rotulo }} <span>{{ totais[g.id] ?? '…' }}</span>
        </button>
        <button class="btn-secundario atualizar" type="button" :disabled="carregando" @click="atualizar">Atualizar</button>
      </div>

      <div class="filtros-linha">
        <input v-model="busca" class="busca" type="search" placeholder="Buscar por título, página ou mensagem" aria-label="Buscar na auditoria" />
        <select v-if="motivosDoGrupo.length > 1" v-model="motivo" class="motivo" aria-label="Motivo">
          <option value="todos">Todos os motivos</option>
          <option v-for="m in motivosDoGrupo" :key="m" :value="m">{{ MOTIVOS[m] || m }}</option>
        </select>
      </div>
    </section>

    <!-- importadas sozinhas, ainda não conferidas (o selo "Conferida" depende disso) -->
    <ParaConferir />

    <!-- dublagem que veio da página de outra versão (remake de mesmo nome): ano da página ≠ ano da obra -->
    <ConferirVinculosWiki />

    <PaginasAlteradasWiki />

    <CoberturaDublagem />

    <IndiceBuscaDubladores />

    <SaudeDocumentos />


    <section class="cartao">
      <p v-if="carregando && !itens.length" class="texto">Carregando…</p>
      <p v-else-if="!itens.length" class="texto">Nada por aqui. 🎉</p>
      <template v-else>
        <div class="lista-topo">
          <span class="memoria">{{ visiveis.length }} de {{ itens.length }} carregados</span>
          <button v-if="visiveis.length" class="link" type="button" @click="resolverVisiveis">Marcar estes como resolvidos</button>
        </div>
        <ul class="itens">
          <li v-for="item in visiveis" :key="item.id" class="item">
            <div class="item-topo">
              <span class="selo" :class="item.grupo">{{ MOTIVOS[item.motivo] || item.motivo }}</span>
              <span class="origem">{{ item.origem === 'lote' ? 'Em lote' : 'Automática' }}</span>
              <span class="data">{{ quando(item.ultimaEm) }}<template v-if="item.tentativas > 1"> · {{ item.tentativas }} tentativas</template></span>
            </div>
            <strong class="item-titulo">{{ item.titulo || item.pagina || item.chave }}</strong>
            <small v-if="item.titulo && item.pagina" class="item-pagina">Página da wiki: {{ item.pagina }}</small>
            <p v-if="item.mensagem" class="item-mensagem">{{ item.mensagem }}</p>
            <p v-else-if="DICAS[item.motivo]" class="item-dica">{{ DICAS[item.motivo] }}</p>
            <div class="item-acoes">
              <RouterLink v-if="rotaDoTitulo(item.chave)" class="link" :to="rotaDoTitulo(item.chave)">Abrir título</RouterLink>
              <a v-if="item.url" class="link" :href="item.url" target="_blank" rel="noopener">Ver na wiki</a>
              <button class="link" type="button" @click="resolver(item)">Resolvido</button>
            </div>
          </li>
        </ul>
        <div v-if="!fim" class="acoes">
          <button class="btn-secundario" type="button" :disabled="carregando" @click="carregar({ maisUm: true })">
            {{ carregando ? 'Carregando…' : 'Carregar mais' }}
          </button>
        </div>
      </template>
    </section>
  </div>
</template>

<style scoped>
.grupos { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.grupo {
  display: inline-flex; align-items: center; gap: 8px; padding: 8px 16px; border-radius: 999px; cursor: pointer;
  border: 1px solid rgba(244, 237, 224, 0.14); background: none; color: var(--muted);
  font-family: var(--ui); font-size: 12px; font-weight: 800;
}
.grupo span { opacity: 0.75; }
.grupo.ativo { border-color: var(--gold); background: var(--gold); color: var(--sobre-destaque); }
.atualizar { margin-left: auto; min-height: 36px; padding: 0 16px; font-size: 11px; }
.filtros-linha { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 16px; }
.busca, .motivo {
  min-height: 40px; padding: 0 16px; border-radius: 999px; border: 1px solid rgba(244, 237, 224, 0.14);
  background: rgba(244, 237, 224, 0.04); color: var(--cream); font-family: var(--ui); font-size: 13px; outline: none;
}
.busca { flex: 1 1 240px; min-width: 0; }
.motivo option { background: var(--ink-2); }
.busca:focus, .motivo:focus { border-color: rgba(var(--gold-rgb), 0.5); }
.lista-topo { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 8px; }
.lista-topo .memoria { margin: 0; }
.itens { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
.item { display: grid; gap: 4px; padding: 16px 16px; border-radius: 12px; background: rgba(244, 237, 224, 0.03); border: 1px solid rgba(244, 237, 224, 0.06); }
.item-topo { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 8px; }
.selo.erro { border-color: rgba(217, 138, 120, 0.5); color: #d98a78; }
.selo.sem-dublagem { border-color: rgba(var(--gold-rgb), 0.45); color: var(--gold); }
.origem, .data { color: var(--muted); font-size: 11px; }
.item-titulo { font-family: var(--ui); font-size: 14px; overflow-wrap: anywhere; }
.item-pagina { color: var(--muted); font-size: 11.5px; overflow-wrap: anywhere; }
.item-mensagem { margin: 0; color: #d98a78; font-size: 12px; overflow-wrap: anywhere; }
.item-dica { margin: 0; color: var(--muted); font-size: 12px; line-height: 1.5; }
.item-acoes { display: flex; flex-wrap: wrap; gap: 16px; margin-top: 4px; }
.link { padding: 0; border: 0; background: none; color: var(--gold); font: inherit; font-size: 12px; text-decoration: underline; cursor: pointer; }
</style>
