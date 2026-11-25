<script setup>
/*
 * Admin → Divulgação → Agenda: um post por dia no TikTok, no padrão da semana. O fluxo:
 *   1. Conexão (uma vez): a chave do Zernio, a conta e quem vê os posts (AgendaConexao)
 *   2. Padrão: o tipo de cada dia e o horário (AgendaPadrao)
 *   3. Preparar a semana: o app escolhe o conteúdo de cada dia, desenha e envia a imagem, escreve a
 *      legenda (services/agendaPosts.js). Cada dia dá para trocar, editar a legenda ou pular.
 *   4. Aprovar e agendar: o servidor manda os aprovados ao Zernio, que publica no horário
 *      (functions/agendaTikTok.js). Ao abrir, confere no Zernio o que já saiu.
 * Regras: utils/agendaPosts.js. Leituras: o padrão e a semana (2 ao abrir); 1 gravação por mudança.
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useUiStore } from '@/stores/ui'
import { useMaterialDivulgacao } from '@/composables/useMaterialDivulgacao'
import CaixaAviso from '@/components/CaixaAviso.vue'
import Carregando from '@/components/Carregando.vue'
import AgendaConexao from './AgendaConexao.vue'
import AgendaPadrao from './AgendaPadrao.vue'
import AgendaDia from './AgendaDia.vue'
import {
  agendarPostsTikTok, cancelarPostTikTok, lerAgendaConfig, lerSemana, salvarAgendaConfig, salvarDia, situacaoPostsTikTok,
} from '@/repositorios/agendaPosts'
import {
  diasDaSemana, grupoDoDia, hojeEmBrasilia, horarioBValido, horarioDoDia, horarioValido, padraoValido, podeAgendar, proximaSemana,
  resumoDaSemana, segundaDaSemana, somarDias, tipoDoDia,
} from '@/utils/agendaPosts'
import { dataDoDia, diaMesCurto } from '@/utils/datas'

const ui = useUiStore()
const material = useMaterialDivulgacao()

const config = ref({})
const conexao = ref({ pronta: false, estado: null })
const semana = ref(proximaSemana())
const dias = ref({})
const carregando = ref(true)
const erro = ref('')
const andamento = ref({}) // { dia: "Montando: …" }
const ocupado = ref(false)
const salvandoPadrao = ref(false)
const resultado = ref(null) // o último "Agendar" / "Testar"

const hoje = hojeEmBrasilia()
const datas = computed(() => diasDaSemana(semana.value))
const padrao = computed(() => padraoValido(config.value.padrao))
const resumo = computed(() => resumoDaSemana(dias.value))
const passou = (dia) => dia < hoje
const rotuloDaSemana = computed(() => `${diaMesCurto(dataDoDia(datas.value[0]))} a ${diaMesCurto(dataDoDia(datas.value[6]))}`)
const agendaveis = computed(() => datas.value.filter((d) => podeAgendar(dias.value[d], d, horarioDoDia(d, config.value))))
// teste A/B de horário: o horário de cada dia e o grupo (utils/agendaPosts.js → horarioDoDia)
const emTesteAB = computed(() => Boolean(horarioBValido(config.value.horarioB)) && horarioBValido(config.value.horarioB) !== horarioValido(config.value.horario))
const rotuloDoHorario = (d) => `${horarioDoDia(d, config.value)}${emTesteAB.value ? ` · ${grupoDoDia(d)}` : ''}`

async function carregarSemana() {
  dias.value = (await lerSemana(semana.value)).dias || {}
  // o que já foi agendado: confere no Zernio se saiu (publicado ou falhou)
  if (Object.values(dias.value).some((p) => p?.estado === 'agendado') && conexao.value.pronta) {
    situacaoPostsTikTok(semana.value)
      .then(async (r) => { if (r?.atualizados) dias.value = (await lerSemana(semana.value)).dias || {} })
      .catch(() => {})
  }
}
async function carregar() {
  carregando.value = true
  erro.value = ''
  try {
    config.value = await lerAgendaConfig()
    await carregarSemana()
  } catch (e) {
    erro.value = e?.message || String(e)
  } finally {
    carregando.value = false
  }
}
onMounted(carregar)
watch(semana, () => carregarSemana().catch((e) => { erro.value = e?.message || String(e) }))
const mudarSemana = (n) => { semana.value = somarDias(semana.value, 7 * n) }

async function salvarPadrao(novo) {
  salvandoPadrao.value = true
  try {
    await salvarAgendaConfig(novo)
    config.value = { ...config.value, ...novo }
    ui.avisar('Padrão salvo ✓')
  } catch (e) {
    ui.avisar(`Não foi possível salvar o padrão (${e?.message || e})`)
  } finally {
    salvandoPadrao.value = false
  }
}

async function gravarDia(dia, post) {
  dias.value = { ...dias.value, [dia]: post }
  await salvarDia(semana.value, dia, post)
}

/* prepara um dia (ou troca: pular os N primeiros que renderiam) */
let fontes = null
async function prepararUm(dia, { pular = 0, evitar = idsDaSemana(dia) } = {}) {
  const tipo = dias.value[dia]?.tipo || tipoDoDia(padrao.value, dia)
  if (!tipo) return
  andamento.value = { ...andamento.value, [dia]: 'Escolhendo o conteúdo…' }
  try {
    const { fontesDaAgenda, prepararDia } = await import('@/services/agendaPosts')
    fontes ||= await fontesDaAgenda()
    if (tipo === 'app') await material.carregarNumeros()
    const post = await prepararDia({
      dia, tipo, fontes, pular, evitar,
      material: { posteres: material.posteres.value, numeros: material.numeros.value },
      usados: config.value.recentes?.[tipo] || {},
      aoAndar: (t) => { andamento.value = { ...andamento.value, [dia]: `Montando: ${t}…` } },
    })
    await gravarDia(dia, post)
  } catch (e) {
    await gravarDia(dia, { tipo, estado: 'rascunho', alvo: null, legenda: '', imagens: [], erro: `Não deu para preparar (${e?.message || e}).` }).catch(() => {})
  } finally {
    const { [dia]: _feito, ...resto } = andamento.value
    andamento.value = resto
  }
}
// os já escolhidos na semana (fora o próprio dia): a mesma voz não sai duas vezes
const idsDaSemana = (fora) => new Set(Object.entries(dias.value).filter(([d, p]) => d !== fora && p?.alvo?.id).map(([, p]) => String(p.alvo.id)))

async function prepararSemana() {
  ocupado.value = true
  try {
    for (const dia of datas.value) {
      const p = dias.value[dia]
      const falta = !passou(dia) && tipoDoDia(padrao.value, dia) && (!p || (!p.imagens?.length && p.estado !== 'pulado'))
      if (falta) await prepararUm(dia)
    }
  } finally {
    ocupado.value = false
  }
}

const trocar = (dia) => prepararUm(dia, { pular: (dias.value[dia]?.tentativa || 0) + 1 })
const mudarEstado = (dia, estado) => gravarDia(dia, { ...dias.value[dia], estado, erro: estado === 'aprovado' ? '' : dias.value[dia]?.erro || '' })
const mudarLegenda = (dia, legenda) => gravarDia(dia, { ...dias.value[dia], legenda })
async function aprovarTodos() {
  for (const d of datas.value) {
    if (!passou(d) && dias.value[d]?.estado === 'rascunho' && dias.value[d]?.imagens?.length) await mudarEstado(d, 'aprovado')
  }
}
async function cancelar(dia) {
  try {
    await cancelarPostTikTok(semana.value, dia)
    await carregarSemana()
    ui.avisar('Agendamento cancelado ✓')
  } catch (e) {
    ui.avisar(`Não deu para cancelar (${e?.message || e})`)
  }
}
async function agendar(testar = false) {
  ocupado.value = true
  resultado.value = null
  try {
    resultado.value = { testar, ...(await agendarPostsTikTok(semana.value, { testar })) }
    if (!testar) await carregarSemana()
  } catch (e) {
    resultado.value = { testar, falhou: e?.message || String(e) }
  } finally {
    ocupado.value = false
  }
}
const nomeDoDia = (dia) => diaMesCurto(dataDoDia(dia))
const contaDosPosts = computed(() => {
  const e = conexao.value.estado
  if (!e) return ''
  const conta = e.criador?.nome || e.contas?.find((c) => c.id === e.contaId)?.nome || ''
  const quem = e.privacidades?.find((p) => p.valor === e.privacidade)?.rotulo || ''
  return [conta, quem].filter(Boolean).join(' · ')
})
</script>

<template>
  <div class="lote d-grid gap-default">
    <AgendaConexao @pronto="(pronta, estado) => { conexao = { pronta, estado } }" />
    <AgendaPadrao :padrao="config.padrao" :horario="config.horario" :horario-b="config.horarioB" :salvando="salvandoPadrao" @salvar="salvarPadrao" />

    <section class="cartao d-grid gap-default">
      <div class="d-flex flex-wrap align-center justify-between gap-sx">
        <div class="d-flex align-center gap-sx">
          <button class="btn-secundario pequeno" type="button" aria-label="Semana anterior" :disabled="ocupado" @click="mudarSemana(-1)">‹</button>
          <h2 class="m-0">Semana de {{ rotuloDaSemana }}</h2>
          <button class="btn-secundario pequeno" type="button" aria-label="Próxima semana" :disabled="ocupado" @click="mudarSemana(1)">›</button>
        </div>
        <button v-if="semana !== segundaDaSemana(hoje)" class="btn-link" type="button" @click="semana = segundaDaSemana(hoje)">Esta semana</button>
      </div>

      <Carregando v-if="carregando" texto="Carregando a agenda…" />
      <CaixaAviso v-else-if="erro" tipo="erro">{{ erro }}</CaixaAviso>
      <template v-else>
        <div class="d-flex flex-wrap gap-sx">
          <button class="btn-principal" type="button" :disabled="ocupado" :aria-busy="ocupado" @click="prepararSemana">Preparar a semana</button>
          <button class="btn-secundario" type="button" :disabled="ocupado || !resumo.rascunho" @click="aprovarTodos">Aprovar todos ({{ resumo.rascunho }})</button>
        </div>
        <div class="dias d-grid gap-default">
          <AgendaDia
            v-for="dia in datas"
            :key="dia"
            :dia="dia"
            :post="dias[dia] || null"
            :tipo="tipoDoDia(padrao, dia)"
            :andamento="andamento[dia] || ''"
            :passou="passou(dia)"
            :horario="rotuloDoHorario(dia)"
            @preparar="prepararUm(dia)"
            @trocar="trocar(dia)"
            @estado="mudarEstado(dia, $event)"
            @legenda="mudarLegenda(dia, $event)"
            @cancelar="cancelar(dia)"
          />
        </div>

        <div class="agendar d-grid gap-sx">
          <CaixaAviso v-if="!conexao.pronta" tipo="atencao" titulo="Falta a conexão">Conecte o Zernio e escolha a conta e quem vê os posts, lá em cima.</CaixaAviso>
          <template v-else>
            <p class="texto m-0">
              Saem em <b>{{ contaDosPosts }}</b>,
              <template v-if="emTesteAB">em dias alternados às {{ horarioValido(config.horario) }} (A) e às {{ horarioBValido(config.horarioB) }} (B) — o teste de horário</template>
              <template v-else>às {{ horarioValido(config.horario) }}</template> (Brasília). O dia "O app" vai marcado como
              "Sua marca" (a divulgação de conteúdo comercial do TikTok). Ao agendar, você confirma que viu as prévias e concorda com a
              <a href="https://www.tiktok.com/legal/page/global/music-usage-confirmation/en" target="_blank" rel="noopener">Confirmação de Uso de Música</a>
              do TikTok.
            </p>
            <div class="d-flex flex-wrap gap-sx">
              <button class="btn-principal" type="button" :disabled="ocupado || !agendaveis.length" :aria-busy="ocupado" @click="agendar(false)">
                Agendar {{ agendaveis.length }} {{ agendaveis.length === 1 ? 'post' : 'posts' }}
              </button>
              <button class="btn-secundario" type="button" :disabled="ocupado || !Object.values(dias).some((p) => p?.imagens?.length)" @click="agendar(true)">Testar no Zernio</button>
            </div>
          </template>
          <template v-if="resultado">
            <CaixaAviso v-if="resultado.falhou" tipo="erro">{{ resultado.falhou }}</CaixaAviso>
            <CaixaAviso v-else-if="resultado.testar" :tipo="resultado.teste?.every((t) => t.pode) ? 'sucesso' : 'atencao'" titulo="Teste no Zernio (nada foi publicado)">
              <span v-for="t in resultado.teste" :key="t.dia" class="d-block">{{ nomeDoDia(t.dia) }}: {{ t.pode ? 'pode publicar ✓' : `não pode (${t.motivo})` }}</span>
              <span v-for="e in resultado.erros" :key="e.dia" class="d-block">{{ nomeDoDia(e.dia) }}: {{ e.erro }}</span>
            </CaixaAviso>
            <CaixaAviso v-else :tipo="resultado.erros?.length ? 'atencao' : 'sucesso'" :titulo="`${resultado.agendados.length} ${resultado.agendados.length === 1 ? 'post agendado' : 'posts agendados'}`">
              <span v-for="e in resultado.erros" :key="e.dia" class="d-block">{{ nomeDoDia(e.dia) }}: {{ e.erro }}</span>
              <template v-if="!resultado.erros?.length">O Zernio publica cada um no horário.</template>
            </CaixaAviso>
          </template>
        </div>
      </template>
    </section>
  </div>
</template>

<style scoped>
.dias { grid-template-columns: repeat(auto-fill, minmax(264px, 1fr)); }
.agendar { border-top: 1px solid rgba(var(--cream-rgb), 0.08); padding-top: 16px; }
.texto a { color: var(--gold); text-decoration: underline; text-underline-offset: 3px; }
</style>
