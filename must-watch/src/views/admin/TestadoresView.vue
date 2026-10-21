<script setup>
/*
 * Admin → Testadores: quem entrou no beta e quem usa de fato, pessoa por pessoa. A situação (Fiel, Ativo,
 * Novo, Sumiu, Só entrou) vem de utils/testadores.js; os dados, da função testadores (functions/testadores.js):
 * quando entrou e por qual convite, a última vez com o app aberto, os dias de uso nos últimos 30 (a faixa
 * de quadradinhos; o app anota 1 dia por pessoa: services/firebase/uso.js), vistos e listas.
 * Lido ao abrir e no "Atualizar" (não fica guardado: são dados de pessoas).
 */
import { computed, onMounted, ref } from 'vue'
import Interruptor from '@/components/Interruptor.vue'
import { useUiStore } from '@/stores/ui'
import { rotuloDoCanal } from '@/utils/listaEspera'
import { SITUACOES, haQuanto, ordenarTestadores, resumoDosTestadores, rotuloDaSituacao } from '@/utils/testadores'

const ui = useUiStore()
const pessoas = ref([])
const atualizadoEm = ref(null)
const carregando = ref(false)
const situacao = ref('')
const busca = ref('')

async function carregar() {
  carregando.value = true
  try {
    const { carregarTestadoresFirebase } = await import('@/services/firebase/testadores')
    const r = await carregarTestadoresFirebase()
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
const data = (ms) => (ms ? new Date(ms).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: '2-digit' }) : '—')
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
    const { definirEditorFirebase } = await import('@/services/firebase/editores')
    await definirEditorFirebase(p.uid, { ativo: novo.ativo, limiteDia: novo.limiteDia })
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
    <section class="cartao">
      <h2>Testadores</h2>
      <p class="texto">
        Quem entrou no beta por convite e quem usa de fato. A faixa mostra os dias em que a pessoa abriu o app nos últimos 30
        (começou a contar no deploy desta tela; antes disso só a última vez é conhecida).
      </p>
      <div class="numeros">
        <div><strong>{{ pessoas.length }}</strong><span>entraram</span></div>
        <div class="ok"><strong>{{ ativos }}</strong><span>usaram nos últimos 7 dias</span></div>
        <div class="erro"><strong>{{ contagem['so-entrou'] || 0 }}</strong><span>só entraram</span></div>
      </div>
      <div class="d-flex flex-wrap gap-sx m-t-default" role="group" aria-label="Filtrar por situação">
        <button class="chip" :class="{ ativo: !situacao }" type="button" :aria-pressed="!situacao" @click="situacao = ''">Todos ({{ pessoas.length }})</button>
        <button
          v-for="s in SITUACOES" :key="s.id" class="chip" :class="{ ativo: situacao === s.id }" type="button"
          :aria-pressed="situacao === s.id" :title="s.dica" @click="situacao = situacao === s.id ? '' : s.id"
        >{{ s.rotulo }} ({{ contagem[s.id] || 0 }})</button>
      </div>
      <div class="d-flex flex-wrap align-center gap-sx m-t-default">
        <input v-model="busca" class="busca" type="search" placeholder="Buscar nome, e-mail, canal ou convite" aria-label="Buscar testadores" />
        <span v-if="atualizadoEm" class="dica m-0">atualizado {{ new Date(atualizadoEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) }}</span>
        <button class="btn-secundario m-l-auto" type="button" :disabled="carregando" @click="carregar">{{ carregando ? 'Carregando…' : 'Atualizar' }}</button>
      </div>
    </section>

    <section v-if="carregando && !pessoas.length" class="cartao"><p class="texto">Carregando…</p></section>
    <section v-else-if="!lista.length" class="cartao">
      <p class="texto">{{ pessoas.length ? 'Ninguém nessa situação ou com essa busca.' : 'Ninguém entrou por convite ainda.' }}</p>
    </section>

    <ul v-else class="pessoas d-grid gap-sx">
      <li v-for="p in lista" :key="p.uid" class="pessoa p-default" :class="`s-${p.situacao}`">
        <div class="quem d-flex align-center gap-default">
          <img v-if="p.foto" class="avatar radius-full" :src="p.foto" alt="" referrerpolicy="no-referrer" loading="lazy" />
          <span v-else class="avatar radius-full flex-center" aria-hidden="true">{{ inicial(p) }}</span>
          <div class="d-grid nome">
            <strong>{{ p.nome || p.email || 'Sem nome' }}</strong>
            <small>{{ p.email || (p.google ? '' : 'sem conta Google') }}</small>
          </div>
          <span class="situacao m-l-auto">{{ rotuloDaSituacao(p.situacao) }}</span>
        </div>

        <div class="dados d-flex flex-wrap gap-default">
          <span><small>Entrou</small> {{ data(p.entrouEm) }} · {{ rotuloDoCanal(p.canal) }}<template v-if="p.convite"> · {{ p.convite }}</template></span>
          <span><small>Última vez</small> {{ haQuanto(p.ultimoUso) }}</span>
          <span><small>Dias de uso</small> {{ p.diasUso30 }} de 30<template v-if="p.diasUsoTotal > p.diasUso30"> ({{ p.diasUsoTotal }} no total)</template></span>
          <span><small>Vistos</small> {{ p.vistos }}</span>
          <span><small>Listas</small> {{ p.listas }}</span>
        </div>

        <div class="faixa" role="img" :aria-label="`Usou o app em ${p.diasUso30} dos últimos 30 dias`">
          <span v-for="(usou, i) in p.dias30" :key="i" :class="{ usou }" :title="usou ? 'usou' : ''"></span>
        </div>

        <!-- editor: sobe dublagens pela página da obra (sem apagar; com limite por dia) -->
        <div class="editor d-flex flex-wrap align-center gap-sx">
          <Interruptor
            :model-value="Boolean(p.editor?.ativo)"
            :rotulo="`Editor: ${p.nome || p.email}`"
            :disabled="salvandoEditor === p.uid || !p.google"
            @update:model-value="definirEditor(p, { ativo: $event })"
          />
          <span class="editor-rotulo">Editor</span>
          <template v-if="p.editor?.ativo">
            <select
              class="editor-limite m-l-auto"
              :value="p.editor.limiteDia"
              :disabled="salvandoEditor === p.uid"
              aria-label="Limite de obras por dia"
              @change="definirEditor(p, { limiteDia: Number($event.target.value) })"
            >
              <option v-for="n in LIMITES" :key="n" :value="n">{{ n }} obras/dia</option>
            </select>
            <small class="editor-hoje">hoje: {{ p.editor.hoje || 0 }} de {{ p.editor.limiteDia }}</small>
          </template>
          <small v-else-if="!p.google" class="editor-hoje">precisa entrar com o Google</small>
        </div>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.busca {
  flex: 1 1 240px; min-width: 0; min-height: 40px; padding: 0 16px; border-radius: 999px; border: 1px solid rgba(244, 237, 224, 0.14);
  background: rgba(244, 237, 224, 0.04); color: var(--cream); font-family: var(--ui); font-size: 13px; outline: none;
}
.busca:focus { border-color: rgba(var(--gold-rgb), 0.5); }
.pessoas { list-style: none; margin: 0; padding: 0; }
.pessoa {
  display: grid; gap: 16px; border-radius: 16px; background: rgba(244, 237, 224, 0.03); border: 1px solid rgba(244, 237, 224, 0.07);
}
.avatar { width: 40px; height: 40px; flex: 0 0 40px; object-fit: cover; background: rgba(var(--gold-rgb), 0.16); color: var(--gold); font-weight: 800; }
.nome { min-width: 0; gap: 4px; }
.nome strong { font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.nome small { color: var(--muted); font-size: 11.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.situacao {
  flex: 0 0 auto; padding: 4px 12px; border-radius: 999px; border: 1px solid rgba(244, 237, 224, 0.2);
  font-size: 10.5px; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; color: var(--muted);
}
.s-fiel .situacao, .s-ativo .situacao { border-color: rgba(111, 168, 160, 0.6); color: var(--teal); }
.s-fiel .situacao { background: rgba(111, 168, 160, 0.14); }
.s-novo .situacao { border-color: rgba(var(--gold-rgb), 0.6); color: var(--gold); }
.s-sumiu .situacao, .s-so-entrou .situacao { border-color: rgba(217, 138, 120, 0.5); color: #d98a78; }
.dados { color: rgba(246, 239, 221, 0.86); font-size: 12.5px; }
.dados small { display: block; color: var(--muted); font-size: 10px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; }
/* os últimos 30 dias, do mais antigo (esquerda) a hoje (direita) */
.faixa { display: grid; grid-template-columns: repeat(30, minmax(0, 1fr)); gap: 4px; }
.faixa span { height: 16px; border-radius: 4px; background: rgba(244, 237, 224, 0.06); }
.faixa span.usou { background: var(--teal); }
.editor { padding-top: 8px; border-top: 1px solid rgba(244, 237, 224, 0.07); }
.editor-rotulo { font-size: 12.5px; font-weight: 700; }
.editor-limite {
  min-height: 32px; padding: 0 8px; border-radius: 8px; border: 1px solid rgba(244, 237, 224, 0.15);
  background: rgba(244, 237, 224, 0.04); color: var(--cream); font: inherit; font-size: 12px;
}
.editor-hoje { color: var(--muted); font-size: 11.5px; }
</style>
