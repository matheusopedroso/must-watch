<script setup>
/*
 * Admin → Editores: o que os editores fizeram e o que pediram para tirar.
 *   Pedidos  o editor não apaga (functions/editores.js): tirar dublador, versão da ficha, a
 *            dublagem inteira, ou mexer numa obra conferida vira pedido. Aprovar grava com o
 *            admin (stores/dublagens.js); recusar só fecha.
 *   Histórico as últimas edições, com antes → depois e o Desfazer (volta os atores tocados e a ficha).
 * Quem é editor e o limite por dia: Admin → Testadores. Regras de texto: utils/editores.js.
 * Custo: 1 consulta dos pedidos + 1 das últimas 60 edições ao abrir.
 */
import { tituloDaObra } from '@/services/tmdb/tituloDaObra'
import NomeDaObra from '@/components/admin/NomeDaObra.vue'
import Carregando from '@/components/Carregando.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import CampoSelect from '@/components/campos/CampoSelect.vue'
import { computed, inject, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import CabecalhoTriagem from '@/components/admin/CabecalhoTriagem.vue'
import { useTriagem } from '@/composables/useTriagem'
import { registrarAcaoAdmin } from '@/repositorios/registroAdmin'
import { useUiStore } from '@/stores/ui'
import { useDublagensStore } from '@/stores/dublagens'
import { descricaoDoPedido, entradasDoPedido, entradasParaDesfazer, mudancasDaEdicao, pedidoDesatualizado, resumoDaEdicao } from '@/utils/editores'
import { dataHora as quando } from '@/utils/datas'

const router = useRouter()
const ui = useUiStore()
const dublagens = useDublagensStore()
const pedidos = ref([])
const edicoes = ref([])
const carregando = ref(false)
const ocupado = ref(null)
const aberta = ref(null) // id da edição com o antes → depois aberto
const filtro = ref('') // uid do editor

const definirPendentes = inject('definirEditoresPendentes', () => {})
watch(() => pedidos.value.length, (n) => { if (!carregando.value) definirPendentes(n) })

const servico = () => import('@/repositorios/editores')
async function carregar() {
  carregando.value = true
  try {
    const { carregarPedidosExclusao, carregarEdicoes } = await servico()
    const [p, e] = await Promise.all([carregarPedidosExclusao(), carregarEdicoes(60)])
    pedidos.value = p
    edicoes.value = e
    definirPendentes(p.length)
  } catch (e) {
    ui.avisar(`Não foi possível carregar (${e?.message || e})`)
  } finally {
    carregando.value = false
  }
}
onMounted(carregar)

const editores = computed(() => {
  const mapa = new Map()
  for (const e of edicoes.value) if (!mapa.has(e.uid)) mapa.set(e.uid, e.nome || e.email || 'Editor')
  return [...mapa.entries()].map(([uid, nome]) => ({ uid, nome }))
})
const edicoesVisiveis = computed(() => edicoes.value.filter((e) => !filtro.value || e.uid === filtro.value))

const ROTULO = { atores: 'Dubladores', ficha: 'Ficha', obra: 'Obra inteira' }
const abrirObra = (chave) => {
  const [tipo, id] = String(chave).split(':')
  router.push({ name: 'detalhes', params: { tipo, id } })
}

/* aprovar: grava como admin (lê a obra de novo antes, para comparar com o que está no ar) */
async function aprovar(p) {
  if (ocupado.value) return false
  ocupado.value = p.id
  try {
    const atores = await dublagens.carregar(p.chave, true)
    const agora = Object.fromEntries(Object.keys(atores || {}).map((id) => [id, dublagens.dubladoresDe(p.chave, id)]))
    if (pedidoDesatualizado(p, { atores: agora, ficha: dublagens.fichaDe(p.chave)?.versoes || [] }) && !(await ui.confirmar({
      grupo: 'Editores',
      titulo: 'A obra mudou depois deste pedido',
      mensagem: 'Alguém editou estes atores (ou a ficha) depois que o pedido foi feito. Aprovar grava o que o editor pediu por cima do que está no ar agora.',
      confirmar: 'Aprovar mesmo assim',
      perigo: true,
    }))) return
    let ok
    if (p.tipo === 'obra') ok = Boolean(await dublagens.apagarObra(p.chave))
    else if (p.tipo === 'ficha') ok = Boolean(await dublagens.salvarFicha(p.chave, p.depois || { versoes: [] }, p.obra || { titulo: p.titulo }))
    else ok = Boolean(await dublagens.definirLote(p.chave, entradasDoPedido(p), p.obra || {}))
    if (!ok) { ui.avisar('Não foi possível aplicar agora'); return false }
    await (await servico()).responderPedido(p.id, 'aprovado')
    pedidos.value = pedidos.value.filter((x) => x.id !== p.id)
    void registrarAcaoAdmin({ acao: 'pedido-aprovado', alvoId: p.id, rotulo: p.titulo || p.chave, detalhe: descricaoDoPedido(p).join(' · ') })
    ui.avisar('Pedido aprovado ✓')
    return true
  } catch (e) {
    ui.avisar(`Não foi possível aprovar (${e?.message || e})`)
    return false
  } finally {
    ocupado.value = null
  }
}

async function recusar(p, { emLote = false } = {}) {
  if (ocupado.value) return false
  ocupado.value = p.id
  try {
    await (await servico()).responderPedido(p.id, 'recusado')
    pedidos.value = pedidos.value.filter((x) => x.id !== p.id)
    void registrarAcaoAdmin({ acao: 'pedido-recusado', alvoId: p.id, rotulo: p.titulo || p.chave, detalhe: descricaoDoPedido(p).join(' · ') })
    if (!emLote) ui.avisar('Pedido recusado')
    return true
  } catch (e) {
    ui.avisar(`Não foi possível recusar (${e?.message || e})`)
    return false
  } finally {
    ocupado.value = null
  }
}

/* triagem dos pedidos: recusar vale para vários; aprovar (que apaga coisas) é um por vez */
const triagem = useTriagem(pedidos, { a: (p) => aprovar(p), r: (p, opcoes) => recusar(p, opcoes) }, { loteSoPara: ['r'] })
const ACOES_LOTE = [{ id: 'r', rotulo: 'Recusar' }]
async function lote(qual) {
  const n = await triagem.emLote(qual)
  if (n > 1) ui.avisar(`${n} pedidos recusados`)
}

/* desfazer: volta os atores tocados (e a ficha) ao que eram antes desta edição */
async function desfazer(e) {
  if (ocupado.value || e.desfeita) return
  if (!(await ui.confirmar({
    grupo: 'Editores',
    titulo: `Desfazer a edição em ${e.titulo || (await tituloDaObra(e.chave)) || e.chave}?`,
    mensagem: 'Os dubladores que esta edição mexeu voltam ao que eram antes dela. Se alguém editou a mesma obra depois, essa mudança também é sobrescrita nesses atores.',
    confirmar: 'Desfazer',
    perigo: true,
  }))) return
  ocupado.value = e.id
  try {
    await dublagens.carregar(e.chave, true)
    const entradas = entradasParaDesfazer(e)
    if (entradas.length && !(await dublagens.definirLote(e.chave, entradas, { ...(e.obra || {}), titulo: e.obra?.titulo || e.titulo }))) {
      ui.avisar('Não foi possível desfazer agora')
      return
    }
    if (Object.prototype.hasOwnProperty.call(e.antes || {}, 'ficha') && !(await dublagens.salvarFicha(e.chave, e.antes.ficha || { versoes: [] }, e.obra || { titulo: e.titulo }))) {
      ui.avisar('Os dubladores voltaram, mas a ficha não: tente de novo')
      return
    }
    // fonte que o editor pôs numa obra sem fonte: sai junto
    if (e.antes && Object.prototype.hasOwnProperty.call(e.antes, 'fonte') && !e.antes.fonte) {
      const { removerFonteDublagem } = await import('@/repositorios/dublagens/obra')
      await removerFonteDublagem(e.chave)
    }
    await (await servico()).marcarEdicaoDesfeita(e.id)
    edicoes.value = edicoes.value.map((x) => (x.id === e.id ? { ...x, desfeita: true } : x))
    void registrarAcaoAdmin({ acao: 'edicao-desfeita', alvoId: e.id, rotulo: e.titulo || e.chave, detalhe: `${e.nome || e.email || 'Editor'} · ${resumoDaEdicao(e)}` })
    ui.avisar('Edição desfeita ✓')
  } catch (err) {
    ui.avisar(`Não foi possível desfazer (${err?.message || err})`)
  } finally {
    ocupado.value = null
  }
}
</script>

<template>
  <div class="lote">
    <details class="ajuda-tela">
      <summary>Como funciona</summary>
      <p>
        O que os editores subiram e o que pediram para tirar. Eles gravam só pela página da obra, com limite por dia, e
        não apagam nada: tirar algo (ou mexer numa obra conferida) chega aqui como pedido. Quem é editor e o limite:
        Testadores.
      </p>
    </details>

    <section class="d-grid gap-sx" aria-labelledby="editores-pedidos">
      <div class="barra-filtros">
        <h2 id="editores-pedidos" class="grupo-titulo">Pedidos<span v-if="pedidos.length" class="contagem">{{ pedidos.length }}</span></h2>
        <button class="btn-secundario pequeno m-l-auto" type="button" :disabled="carregando" @click="carregar">{{ carregando ? 'Carregando…' : 'Atualizar' }}</button>
      </div>
      <Carregando v-if="carregando && !pedidos.length" texto="Carregando…" />
      <EstadoVazio v-else-if="!pedidos.length" compacto texto="Nenhum pedido esperando ✓" />
      <template v-else>
      <CabecalhoTriagem :triagem="triagem" :total="pedidos.length" :acoes="ACOES_LOTE" @acao="lote" />
      <ul class="lista-densa">
        <li
          v-for="(p, i) in pedidos"
          :key="p.id"
          class="item-fila"
          :class="{ marcado: triagem.marcados.value.has(p.id) }"
          :data-triagem-foco="triagem.foco.value === i"
          @click="triagem.foco.value = i"
        >
          <input class="marcar" type="checkbox" :checked="triagem.marcados.value.has(p.id)" aria-label="Marcar este pedido" @change="triagem.marcar(p.id)" />
          <div class="info d-grid gap-sx">
            <div class="d-flex align-center flex-wrap gap-sx">
              <span class="selo">{{ ROTULO[p.tipo] || p.tipo }}</span>
              <button class="obra" type="button" @click="abrirObra(p.chave)"><NomeDaObra :chave="p.chave" :titulo="p.titulo" /></button>
              <span class="data">{{ quando(p.criadoEm) }}</span>
            </div>
            <ul class="linhas">
              <li v-for="(l, j) in descricaoDoPedido(p)" :key="j">{{ l }}</li>
            </ul>
            <small class="quem">{{ p.nome || p.email || 'Editor' }}<template v-if="p.motivo"> · {{ p.motivo }}</template></small>
          </div>
          <div class="acoes-item d-flex gap-sx">
            <button class="btn-secundario pequeno" type="button" :disabled="ocupado === p.id" @click="recusar(p)">Recusar</button>
            <button class="btn-principal pequeno" type="button" :disabled="ocupado === p.id" @click="aprovar(p)">Aprovar</button>
          </div>
        </li>
      </ul>
      </template>
    </section>

    <section class="d-grid gap-sx" aria-labelledby="editores-historico">
      <div class="barra-filtros">
        <h2 id="editores-historico" class="grupo-titulo">Histórico<span v-if="edicoes.length" class="contagem">{{ edicoesVisiveis.length }}</span></h2>
        <CampoSelect
          v-if="editores.length > 1"
          v-model="filtro"
          class="filtro m-l-auto"
          compacto
          rotulo="Filtrar por editor"
          :opcoes="[{ valor: '', rotulo: 'Todos os editores' }, ...editores.map((ed) => ({ valor: ed.uid, rotulo: ed.nome }))]"
        />
      </div>
      <p v-if="!edicoesVisiveis.length" class="vazio-lista">{{ carregando ? 'Carregando…' : 'Nenhuma edição ainda.' }}</p>
      <ul v-else class="lista-densa">
        <li v-for="e in edicoesVisiveis" :key="e.id" class="item" :class="{ desfeita: e.desfeita }">
          <div class="info d-grid gap-sx">
            <div class="d-flex align-center flex-wrap gap-sx">
              <button class="obra" type="button" @click="abrirObra(e.chave)"><NomeDaObra :chave="e.chave" :titulo="e.titulo" /></button>
              <span class="data">{{ quando(e.em) }} · {{ e.nome || e.email || 'Editor' }}</span>
              <span v-if="e.desfeita" class="selo">Desfeita</span>
            </div>
            <small v-if="e.criados?.dubladores?.length || e.criados?.estudios?.length" class="quem">
              Criou {{ e.criados.dubladores?.length || 0 }} {{ e.criados.dubladores?.length === 1 ? 'dublador novo' : 'dubladores novos' }}<template v-if="e.criados.estudios?.length"> e {{ e.criados.estudios.join(', ') }}</template>
            </small>
            <button class="resumo" type="button" :aria-expanded="aberta === e.id" @click="aberta = aberta === e.id ? null : e.id">
              {{ resumoDaEdicao(e) }} · {{ aberta === e.id ? 'esconder' : 'ver antes → depois' }}
            </button>
            <ul v-if="aberta === e.id" class="linhas">
              <li v-for="a in mudancasDaEdicao(e).atores.filter((x) => x.mudou)" :key="a.id">
                <b>{{ a.ator }}</b><template v-if="a.personagem"> ({{ a.personagem }})</template>: {{ a.novo ? 'novo →' : `${a.antes} →` }} {{ a.depois }}
              </li>
              <li v-if="mudancasDaEdicao(e).ficha">
                <b>Ficha</b>: {{ mudancasDaEdicao(e).ficha.antes }} → {{ mudancasDaEdicao(e).ficha.depois }} versões
              </li>
            </ul>
          </div>
          <div class="acoes-item d-flex gap-sx">
            <button class="btn-secundario pequeno" type="button" :disabled="e.desfeita || ocupado === e.id" @click="desfazer(e)">{{ e.desfeita ? 'Desfeita' : 'Desfazer' }}</button>
          </div>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.item { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: start; gap: 16px; }
.item.desfeita { opacity: 0.6; }
.info { min-width: 0; }
.obra { padding: 0; border: 0; background: none; color: var(--cream); font: inherit; font-weight: 700; font-size: 0.875rem; text-align: left; cursor: pointer; }
.obra:hover { color: var(--gold); }
.data, .quem { color: var(--muted); font-size: var(--texto-min); }
.linhas { margin: 0; padding-left: 16px; font-size: 0.7812rem; line-height: 1.55; color: rgba(var(--cream-rgb), 0.86); }
.resumo { justify-self: start; padding: 0; border: 0; background: none; color: var(--gold); font: inherit; font-size: 0.75rem; cursor: pointer; }
.filtro { width: auto; flex: 0 1 240px; }
@media (max-width: 560px) {
  .item { grid-template-columns: minmax(0, 1fr); }
  .acoes-item { justify-content: flex-end; }
}
</style>
