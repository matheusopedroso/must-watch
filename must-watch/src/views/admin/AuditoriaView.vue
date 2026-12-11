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
import NomeDaObra from '@/components/admin/NomeDaObra.vue'
import Carregando from '@/components/Carregando.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import CampoSelect from '@/components/campos/CampoSelect.vue'
import { computed, onMounted, ref } from 'vue'
import { useAbaNaUrl } from '@/composables/useAbaNaUrl'
import { useUiStore } from '@/stores/ui'
import { useDublagensStore } from '@/stores/dublagens'
import ConferirVinculosWiki from '@/components/admin/ConferirVinculosWiki.vue'
import PaginasAlteradasWiki from '@/components/admin/PaginasAlteradasWiki.vue'
import LigarPaginaAoTitulo from '@/components/admin/LigarPaginaAoTitulo.vue'
import ParaConferir from '@/components/admin/ParaConferir.vue'
import DublagensIncompletas from '@/components/admin/DublagensIncompletas.vue'
import PendenciasImportacao from '@/components/admin/PendenciasImportacao.vue'
import VersoesTrocadas from '@/components/admin/VersoesTrocadas.vue'
import { contarProblemasDublagem, listarProblemasDublagem, resolverProblemasDublagem } from '@/repositorios/auditoria'
import { semAcentoMinusculo } from '@/utils/texto'
import { dataHora as quando } from '@/utils/datas'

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
  divergencia: 'Wiki e DubLanet discordam',
}
const DICAS = {
  'sem-pagina': 'Nenhuma página da Dublagem Wiki foi encontrada para este título.',
  'sem-tabela': 'A página existe, mas não tem a tabela de elenco com os dubladores.',
  'sem-correspondencia': 'A página foi lida, mas não deu para ligar com segurança ao título certo do TMDB (ou a nenhum ator do elenco).',
  divergencia: 'O lote completou com o DubLanet e achou atores com outro dublador lá. Nada foi trocado: confira no título qual está certo.',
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
    const pagina = await listarProblemasDublagem(grupo.value, { depoisDe })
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
  await Promise.all([carregar(), contarProblemasDublagem().then((t) => { totais.value = t })])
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

const normalizar = semAcentoMinusculo
const motivosDoGrupo = computed(() => [...new Set(itens.value.map((i) => i.motivo))])
const visiveis = computed(() => {
  const termo = normalizar(busca.value.trim())
  return itens.value.filter((i) => (motivo.value === 'todos' || i.motivo === motivo.value)
    && (!termo || normalizar(`${i.titulo} ${i.pagina} ${i.chave} ${i.mensagem}`).includes(termo)))
})

async function resolver(item) {
  try {
    await resolverProblemasDublagem([item.id])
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
    for (let i = 0; i < lista.length; i += 400) await resolverProblemasDublagem(lista.slice(i, i + 400).map((x) => x.id))
    const ids = new Set(lista.map((x) => x.id))
    itens.value = itens.value.filter((x) => !ids.has(x.id))
    contarProblemasDublagem().then((t) => { totais.value = t })
  } catch (erro) {
    ui.avisar(`Não foi possível marcar como resolvidos (${erro?.message || erro})`)
  }
}

/*
 * "Reconferir divergências": os títulos com aviso do DubLanet passam de novo pelas regras de hoje
 * (services/importacaoEmLote.js → reconferirDivergencia). O aviso falso sai daqui e do título; o
 * verdadeiro fica, regravado. Lê todas as páginas do grupo antes (50 por vez) para achar todos.
 */
const dublagens = useDublagensStore()
const reconferindo = ref(null) // { feitos, total } durante
async function reconferirDivergencias() {
  if (reconferindo.value) return
  reconferindo.value = { feitos: 0, total: 0 }
  try {
    const todos = [...itens.value]
    for (let fimDoGrupo = fim.value; !fimDoGrupo;) {
      const pagina = await listarProblemasDublagem('erro', { depoisDe: todos[todos.length - 1]?.ultimaEm })
      todos.push(...pagina.itens)
      fimDoGrupo = pagina.fim
    }
    const lista = todos.filter((i) => i.motivo === 'divergencia' && i.chave)
    if (!lista.length) { ui.avisar('Nenhuma divergência para reconferir'); return }
    reconferindo.value = { feitos: 0, total: lista.length }
    const { reconferirDivergencia } = await import('@/services/importacaoEmLote')
    let sairam = 0
    let falharam = 0
    for (const item of lista) {
      try {
        const { n } = await reconferirDivergencia(item.chave, { dublagens })
        if (!n) {
          await resolverProblemasDublagem([item.id])
          itens.value = itens.value.filter((i) => i.id !== item.id)
          sairam++
        }
      } catch {
        falharam++ // fica como estava; dá para tentar de novo
      }
      reconferindo.value = { ...reconferindo.value, feitos: reconferindo.value.feitos + 1 }
    }
    ui.avisar(`${sairam} ${sairam === 1 ? 'aviso falso saiu' : 'avisos falsos saíram'}, ${lista.length - sairam - falharam} ${lista.length - sairam - falharam === 1 ? 'continua' : 'continuam'}${falharam ? ` · ${falharam} não deu para conferir agora` : ''}`)
    contarProblemasDublagem().then((t) => { totais.value = t })
  } catch (erro) {
    ui.avisar(`Não foi possível reconferir (${erro?.message || erro})`)
  } finally {
    reconferindo.value = null
  }
}

// "filme:603" -> rota da página do título
const rotaDoTitulo = (chave) => {
  const [tipo, id] = String(chave || '').split(':')
  return tipo && id ? { name: 'detalhes', params: { tipo, id } } : null
}
</script>

<template>
  <div class="lote">
    <details class="ajuda-tela">
      <summary>Como funciona</summary>
      <p>
        O que a automação não conseguiu importar, da importação automática (ao abrir um título) e da em lote.
        Quando um título é importado com sucesso depois, ele sai daqui sozinho. Embaixo, as outras conferências
        (importadas para conferir, vínculos, páginas da wiki que mudaram, cobertura e índices).
      </p>
    </details>

    <section class="d-grid gap-sx" aria-label="O que a automação não importou">
      <div class="barra-filtros" role="group" aria-label="Tipo de problema">
        <button
          v-for="g in GRUPOS"
          :key="g.id"
          class="chip"
          :class="{ ativo: grupo === g.id }"
          :aria-pressed="grupo === g.id"
          type="button"
          @click="trocarGrupo(g.id)"
        >{{ g.rotulo }} · {{ totais[g.id] ?? '…' }}</button>
        <button
          v-if="grupo === 'erro'"
          class="btn-secundario pequeno m-l-auto"
          type="button"
          :disabled="Boolean(reconferindo) || carregando"
          title="Passa os títulos com divergência do DubLanet pelas regras de hoje: o aviso falso sai sozinho"
          @click="reconferirDivergencias"
        >{{ reconferindo ? `Reconferindo ${reconferindo.feitos} de ${reconferindo.total || '…'}` : 'Reconferir divergências' }}</button>
        <button class="btn-secundario pequeno" :class="{ 'm-l-auto': grupo !== 'erro' }" type="button" :disabled="carregando" @click="atualizar">{{ carregando ? 'Carregando…' : 'Atualizar' }}</button>
      </div>
      <div class="barra-filtros">
        <input v-model="busca" class="busca" type="search" placeholder="Buscar por título, página ou mensagem" aria-label="Buscar na auditoria" />
        <CampoSelect
          v-if="motivosDoGrupo.length > 1"
          v-model="motivo"
          class="motivo"
          compacto
          rotulo="Motivo"
          :opcoes="[{ valor: 'todos', rotulo: 'Todos os motivos' }, ...motivosDoGrupo.map((m) => ({ valor: m, rotulo: MOTIVOS[m] || m }))]"
        />
      </div>

      <Carregando v-if="carregando && !itens.length" texto="Carregando…" />
      <EstadoVazio v-else-if="!itens.length" compacto texto="Nada por aqui ✓" />
      <template v-else>
        <div class="d-flex flex-wrap align-center gap-sx p-i-default">
          <span class="carregados">{{ visiveis.length }} de {{ itens.length }} carregados</span>
          <button v-if="visiveis.length" class="link m-l-auto" type="button" @click="resolverVisiveis">Marcar estes como resolvidos</button>
        </div>
        <ul class="lista-densa">
          <li v-for="item in visiveis" :key="item.id" class="item d-grid gap-sx">
            <div class="d-flex flex-wrap align-center gap-sx">
              <span class="selo" :class="item.grupo">{{ MOTIVOS[item.motivo] || item.motivo }}</span>
              <strong class="item-titulo"><NomeDaObra :chave="item.chave" :titulo="item.titulo || item.pagina" /></strong>
              <span class="data">{{ item.origem === 'lote' ? 'Em lote' : 'Automática' }} · {{ quando(item.ultimaEm) }}<template v-if="item.tentativas > 1"> · {{ item.tentativas }} tentativas</template></span>
            </div>
            <small v-if="item.titulo && item.pagina" class="item-pagina">Página da wiki: {{ item.pagina }}</small>
            <p v-if="item.mensagem" class="item-mensagem">{{ item.mensagem }}</p>
            <p v-else-if="DICAS[item.motivo]" class="item-dica">{{ DICAS[item.motivo] }}</p>
            <div class="d-flex flex-wrap gap-default">
              <RouterLink v-if="rotaDoTitulo(item.chave)" class="link" :to="rotaDoTitulo(item.chave)">Abrir título</RouterLink>
              <a v-if="item.url" class="link" :href="item.url" target="_blank" rel="noopener">Ver na wiki</a>
              <button class="link" type="button" @click="resolver(item)">Resolvido</button>
            </div>
            <!-- não casou com o TMDB: escolher o título à mão e importar a página nele -->
            <LigarPaginaAoTitulo v-if="item.motivo === 'sem-correspondencia' && item.pagina && !item.chave" :pagina="item.pagina" />
          </li>
        </ul>
        <button v-if="!fim" class="btn-secundario pequeno justify-self-start" type="button" :disabled="carregando" @click="carregar({ maisUm: true })">
          {{ carregando ? 'Carregando…' : 'Carregar mais' }}
        </button>
      </template>
    </section>

    <h2 class="grupo-titulo m-t-default">Outras conferências</h2>
    <!-- importadas sozinhas, ainda não conferidas (o selo "Conferida" depende disso) -->
    <ParaConferir />
    <DublagensIncompletas />
    <!-- linhas da ficha sem ator no elenco do TMDB: a rotina grava quando o ator aparecer -->
    <PendenciasImportacao />
    <!-- dublagem que veio da página de outra versão (remake de mesmo nome): ano da página ≠ ano da obra -->
    <ConferirVinculosWiki />
    <!-- 2ª dublagem que substituiu a da wiki (importação antiga): o estúdio volta como versão -->
    <VersoesTrocadas />
    <PaginasAlteradasWiki />
  </div>
</template>

<style scoped>
.busca {
  min-height: 40px; padding: 0 16px; border-radius: var(--raio-pilula); border: 1px solid rgba(var(--cream-rgb), 0.14);
  background: rgba(var(--cream-rgb), 0.04); color: var(--cream); font-family: var(--ui); font-size: 0.8125rem; outline: none;
}
.busca { flex: 1 1 240px; min-width: 0; }
.motivo { width: auto; flex: 0 1 280px; }
.busca:focus { border-color: rgba(var(--gold-rgb), 0.5); }
.carregados { color: var(--muted); font-size: var(--texto-min); }
.selo.erro { border-color: rgba(var(--erro-rgb), 0.5); color: var(--erro); }
.selo.sem-dublagem { border-color: rgba(var(--gold-rgb), 0.45); color: var(--gold); }
.data { color: var(--muted); font-size: var(--texto-min); }
.item-titulo { font-family: var(--ui); font-size: 0.875rem; overflow-wrap: anywhere; }
.item-pagina { color: var(--muted); font-size: var(--texto-min); overflow-wrap: anywhere; }
.item-mensagem { margin: 0; color: var(--erro); font-size: 0.75rem; overflow-wrap: anywhere; }
.item-dica { margin: 0; color: var(--muted); font-size: 0.75rem; line-height: 1.5; }
.link { padding: 0; border: 0; background: none; color: var(--gold); font: inherit; font-size: 0.75rem; text-decoration: underline; cursor: pointer; }
</style>
