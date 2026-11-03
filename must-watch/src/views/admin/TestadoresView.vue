<script setup>
/*
 * Admin → Testadores: quem entrou no beta e quem usa de fato, pessoa por pessoa. A situação (Fiel, Ativo,
 * Novo, Sumiu, Só entrou) vem de utils/testadores.js; os dados, da função testadores (functions/testadores.js):
 * quando entrou e por qual convite, a última vez com o app aberto, os dias de uso nos últimos 30 (a faixa
 * de quadradinhos; o app anota 1 dia por pessoa: services/firebase/uso.js), vistos e listas.
 * Lido ao abrir e no "Atualizar" (não fica guardado: são dados de pessoas).
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import Interruptor from '@/components/Interruptor.vue'
import { useUiStore } from '@/stores/ui'
import { rotuloDoCanal } from '@/utils/listaEspera'
import { SITUACOES, haQuanto, ordenarTestadores, resumoDosTestadores, rotuloDaSituacao } from '@/utils/testadores'
import { formatarData, hora } from '@/utils/datas'

const ui = useUiStore()
const pessoas = ref([])
const atualizadoEm = ref(null)
const carregando = ref(false)
const situacao = ref('')
// a busca rápida do admin (Ctrl+K) chega aqui com ?busca= (também com a tela já aberta)
const route = useRoute()
const busca = ref('')
watch(() => route.query.busca, (valor) => { if (typeof valor === 'string') busca.value = valor }, { immediate: true })

async function carregar() {
  carregando.value = true
  try {
    const { carregarTestadores } = await import('@/repositorios/testadores')
    const r = await carregarTestadores()
    pessoas.value = r.pessoas
    atualizadoEm.value = r.atualizadoEm
  } catch (e) {
    ui.avisar(`Não foi possível carregar os testadores (${e?.message || e})`)
  } finally {
    carregando.value = false
  }
}
onMounted(carregar)

const contagem = computed(() => resumoDosTestadores(pessoas.value))
const lista = computed(() => ordenarTestadores(pessoas.value, { situacao: situacao.value, busca: busca.value }))
// quantos usaram nos últimos 7 dias, do total (o número que diz se o beta está vivo)
const ativos = computed(() => (contagem.value.fiel || 0) + (contagem.value.ativo || 0))
const data = (ms) => formatarData(ms, { day: '2-digit', month: 'short', year: '2-digit' }) || '—'
const inicial = (p) => String(p.nome || p.email || '?').trim().charAt(0).toUpperCase()

/*
 * Editor (functions/editores.js): sobe dublagens pela página da obra, com limite por dia e sem
 * apagar nada (o que ele tira vira pedido em Admin → Editores). Ligar e desligar valem na hora
 * para o servidor; as ferramentas aparecem para a pessoa na próxima vez que o app renovar a sessão.
 */
const LIMITES = [10, 20, 30, 50, 100]
const salvandoEditor = ref(null)
async function definirEditor(p, mudanca) {
  if (salvandoEditor.value) return
  const atual = p.editor || { ativo: false, limiteDia: 30, hoje: 0 }
  const novo = { ...atual, ...mudanca }
  salvandoEditor.value = p.uid
  try {
    // (esta tela já tem uma função definirEditor: a do banco entra com outro nome)
    const { definirEditor: gravarEditor } = await import('@/repositorios/editores')
    await gravarEditor(p.uid, { ativo: novo.ativo, limiteDia: novo.limiteDia })
    pessoas.value = pessoas.value.map((x) => (x.uid === p.uid ? { ...x, editor: novo } : x))
    if ('ativo' in mudanca) ui.avisar(novo.ativo ? `${p.nome || p.email} agora é editor ✓` : `${p.nome || p.email} não é mais editor`)
  } catch (e) {
    ui.avisar(`Não foi possível salvar (${e?.message || e})`)
  } finally {
    salvandoEditor.value = null
  }
}
</script>

<template>
  <div class="lote">
    <div class="numeros">
      <div><strong>{{ pessoas.length }}</strong><span>entraram</span></div>
      <div class="ok"><strong>{{ ativos }}</strong><span>usaram nos últimos 7 dias</span></div>
      <div class="erro"><strong>{{ contagem['so-entrou'] || 0 }}</strong><span>só entraram</span></div>
    </div>

    <details class="ajuda-tela">
      <summary>Como funciona</summary>
      <p>
        Quem entrou no beta por convite e quem usa de fato. A faixa mostra os dias em que a pessoa abriu o app nos últimos 30
        (começou a contar no deploy desta tela; antes disso só a última vez é conhecida). Editor sobe dublagens pela página
        da obra, com limite por dia e sem apagar nada; vale na próxima vez que o app da pessoa renovar a sessão.
      </p>
    </details>

    <div class="d-grid gap-sx">
      <div class="barra-filtros" role="group" aria-label="Filtrar por situação">
        <button class="chip" :class="{ ativo: !situacao }" type="button" :aria-pressed="!situacao" @click="situacao = ''">Todos ({{ pessoas.length }})</button>
        <button
          v-for="s in SITUACOES" :key="s.id" class="chip" :class="{ ativo: situacao === s.id }" type="button"
          :aria-pressed="situacao === s.id" :title="s.dica" @click="situacao = situacao === s.id ? '' : s.id"
        >{{ s.rotulo }} ({{ contagem[s.id] || 0 }})</button>
      </div>
      <div class="barra-filtros">
        <input v-model="busca" class="busca" type="search" placeholder="Buscar nome, e-mail, canal ou convite" aria-label="Buscar testadores" />
        <span v-if="atualizadoEm" class="dica m-0">atualizado {{ hora(atualizadoEm) }}</span>
        <button class="btn-secundario pequeno m-l-auto" type="button" :disabled="carregando" @click="carregar">{{ carregando ? 'Carregando…' : 'Atualizar' }}</button>
      </div>
    </div>

    <p v-if="carregando && !pessoas.length" class="vazio-lista">Carregando…</p>
    <p v-else-if="!lista.length" class="vazio-lista">
      {{ pessoas.length ? 'Ninguém nessa situação ou com essa busca.' : 'Ninguém entrou por convite ainda.' }}
    </p>

    <!-- tabela no computador (container ≥ 1040px); no celular, cada pessoa vira um bloco -->
    <div v-else class="tabela-testadores">
      <div class="linha cabecalho" aria-hidden="true">
        <span class="c-quem">Pessoa</span>
        <span class="c-situacao">Situação</span>
        <span class="c-entrou">Entrou</span>
        <span class="c-ultima">Última vez</span>
        <span class="c-uso">Uso em 30 dias</span>
        <span class="c-vistos">Vistos</span>
        <span class="c-listas">Listas</span>
        <span class="c-editor">Editor</span>
      </div>
      <ul class="lista-densa">
        <li v-for="p in lista" :key="p.uid" class="linha" :class="`s-${p.situacao}`">
          <div class="c-quem d-flex align-center gap-sx">
            <img v-if="p.foto" class="avatar radius-full" :src="p.foto" alt="" referrerpolicy="no-referrer" loading="lazy" />
            <span v-else class="avatar radius-full flex-center" aria-hidden="true">{{ inicial(p) }}</span>
            <div class="d-grid nome">
              <strong>{{ p.nome || p.email || 'Sem nome' }}</strong>
              <small>{{ p.email || (p.google ? '' : 'sem conta Google') }}</small>
            </div>
          </div>
          <div class="c-situacao"><span class="situacao">{{ rotuloDaSituacao(p.situacao) }}</span></div>
          <div class="c-entrou celula">
            <small class="rot">Entrou</small>
            <span>{{ data(p.entrouEm) }}</span>
            <small class="sub">{{ rotuloDoCanal(p.canal) }}<template v-if="p.convite"> · {{ p.convite }}</template></small>
          </div>
          <div class="c-ultima celula"><small class="rot">Última vez</small><span>{{ haQuanto(p.ultimoUso) }}</span></div>
          <div class="c-uso celula">
            <small class="rot">Uso em 30 dias</small>
            <div class="d-flex align-center gap-sx">
              <div class="faixa" role="img" :aria-label="`Usou o app em ${p.diasUso30} dos últimos 30 dias`">
                <span v-for="(usou, i) in p.dias30" :key="i" :class="{ usou }"></span>
              </div>
              <small class="dias" :title="p.diasUsoTotal > p.diasUso30 ? `${p.diasUsoTotal} dias no total` : ''">{{ p.diasUso30 }}/30</small>
            </div>
          </div>
          <div class="c-vistos celula"><small class="rot">Vistos</small><span>{{ p.vistos }}</span></div>
          <div class="c-listas celula"><small class="rot">Listas</small><span>{{ p.listas }}</span></div>
          <!-- editor: sobe dublagens pela página da obra (sem apagar; com limite por dia) -->
          <div class="c-editor d-flex flex-wrap align-center gap-sx">
            <Interruptor
              :model-value="Boolean(p.editor?.ativo)"
              :rotulo="`Editor: ${p.nome || p.email}`"
              :disabled="salvandoEditor === p.uid || !p.google"
              @update:model-value="definirEditor(p, { ativo: $event })"
            />
            <template v-if="p.editor?.ativo">
              <select
                class="editor-limite"
                :value="p.editor.limiteDia"
                :disabled="salvandoEditor === p.uid"
                aria-label="Limite de obras por dia"
                @change="definirEditor(p, { limiteDia: Number($event.target.value) })"
              >
                <option v-for="n in LIMITES" :key="n" :value="n">{{ n }}/dia</option>
              </select>
              <small class="sub">hoje {{ p.editor.hoje || 0 }}</small>
            </template>
            <small v-else class="sub">{{ p.google ? 'não é editor' : 'sem Google' }}</small>
          </div>
        </li>
      </ul>
    </div>
  </div>
</template>

<style scoped>
.busca {
  flex: 1 1 240px; min-width: 0; min-height: 40px; padding: 0 16px; border-radius: var(--raio-pilula); border: 1px solid rgba(var(--cream-rgb), 0.14);
  background: rgba(var(--cream-rgb), 0.04); color: var(--cream); font-family: var(--ui); font-size: 13px; outline: none;
}
.busca:focus { border-color: rgba(var(--gold-rgb), 0.5); }

/* celular e telas estreitas: cada pessoa num bloco de 3 colunas */
.tabela-testadores { container-type: inline-size; }
.linha {
  display: grid; align-items: center; gap: 8px 16px;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  grid-template-areas:
    "quem quem situacao"
    "entrou entrou entrou"
    "ultima vistos listas"
    "uso uso uso"
    "editor editor editor";
}
.cabecalho { display: none; }
.c-quem { grid-area: quem; min-width: 0; }
.c-situacao { grid-area: situacao; justify-self: end; }
.c-entrou { grid-area: entrou; }
.c-ultima { grid-area: ultima; }
.c-uso { grid-area: uso; }
.c-vistos { grid-area: vistos; }
.c-listas { grid-area: listas; }
.c-editor { grid-area: editor; }
.celula { display: grid; gap: 2px; min-width: 0; font-size: 12.5px; color: rgba(var(--cream-rgb), 0.9); }
.rot { color: var(--muted); font-size: var(--texto-min); font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; }
.sub { color: var(--muted); font-size: var(--texto-min); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

/* computador: uma linha por pessoa, com o cabeçalho das colunas */
@container (min-width: 1040px) {
  .linha {
    grid-template-columns: minmax(0, 1.6fr) 96px minmax(0, 1.1fr) 104px 168px 56px 56px 200px;
    grid-template-areas: "quem situacao entrou ultima uso vistos listas editor";
  }
  .lista-densa > li.linha { padding-block: 8px; }
  .c-situacao { justify-self: start; }
  .cabecalho {
    display: grid; padding: 0 16px 8px; color: var(--muted);
    font-family: var(--ui); font-size: var(--texto-min); font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase;
  }
  .rot { display: none; }
  .c-vistos, .c-listas { text-align: right; }
}

.avatar { width: 32px; height: 32px; flex: 0 0 32px; object-fit: cover; background: rgba(var(--gold-rgb), 0.16); color: var(--gold); font-weight: 800; font-size: 13px; }
.nome { min-width: 0; gap: 2px; }
.nome strong { font-size: 13.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.nome small { color: var(--muted); font-size: var(--texto-min); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.situacao {
  display: inline-block; padding: 2px 8px; border-radius: var(--raio-pilula); border: 1px solid rgba(var(--cream-rgb), 0.2);
  font-size: var(--texto-min); font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; color: var(--muted); white-space: nowrap;
}
.s-fiel .situacao, .s-ativo .situacao { border-color: rgba(var(--teal-rgb), 0.6); color: var(--teal); }
.s-fiel .situacao { background: rgba(var(--teal-rgb), 0.14); }
.s-novo .situacao { border-color: rgba(var(--gold-rgb), 0.6); color: var(--gold); }
.s-sumiu .situacao, .s-so-entrou .situacao { border-color: rgba(var(--erro-rgb), 0.5); color: var(--erro); }
/* os últimos 30 dias, do mais antigo (esquerda) a hoje (direita): um gráfico miúdo, daí o vão de 2px */
.faixa { flex: 1; display: grid; grid-template-columns: repeat(30, minmax(0, 1fr)); gap: 2px; min-width: 0; }
.faixa span { height: 12px; border-radius: 2px; background: rgba(var(--cream-rgb), 0.07); }
.faixa span.usou { background: var(--teal); }
.dias { flex: 0 0 auto; color: var(--muted); font-size: var(--texto-min); font-variant-numeric: tabular-nums; }
.editor-limite {
  min-height: 32px; padding: 0 8px; border-radius: var(--raio-sx); border: 1px solid rgba(var(--cream-rgb), 0.15);
  background: rgba(var(--cream-rgb), 0.04); color: var(--cream); font: inherit; font-size: 12px;
}
</style>
