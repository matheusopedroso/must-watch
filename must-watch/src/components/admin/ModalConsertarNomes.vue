<script setup>
/*
 * "Consertar nomes" (admin, filtro Suspeitos da tela Dubladores; 21/12/2026). O plano vem do índice da Busca, que já
 * está no aparelho (utils/consertoDeNomes.js → planoDeConserto: nenhuma leitura para montar). A tela mostra o antes e
 * o depois de cada um; nada é gravado sem o admin escolher e confirmar. Aplica UM POR VEZ, com o andamento e o
 * resultado de cada linha, respeitando o limite do dia (useFranquiaDoDia → esperarFranquia) — e dá para parar.
 *   apagar   → dubladores.excluir (sai das obras; o ator fica "sem dublador identificado")
 *   juntar   → as dublagens e as vozes adicionais passam para quem já tem o nome certo; o cadastro errado sai
 *   renomear → o mesmo cadastro com o nome certo (o mesmo id: só o nome) ou as obras para o cadastro do nome certo
 *   dividir  → duas pessoas num nome: as obras passam para a 1ª e a 2ª entra junto em cada uma (incluirJunto)
 *   conferir → só a lista, com o link: à mão (duas pessoas num nome, "MPB-4"…)
 */
import { computed, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import ModalBase from '@/components/ModalBase.vue'
import CaixaAviso from '@/components/CaixaAviso.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import { ACOES_DO_CONSERTO, planoDeConserto } from '@/utils/consertoDeNomes'
import { rotaPessoa } from '@/utils/rotasPessoa'
import { plural } from '@/utils/numeros'
import { useDubladoresStore } from '@/stores/dubladores'
import { useDublagensStore } from '@/stores/dublagens'
import { useUiStore } from '@/stores/ui'
import { useFranquiaDoDia } from '@/composables/useFranquiaDoDia'
import { useAcoesDublador } from '@/composables/useAcoesDublador'

const props = defineProps({ aberto: { type: Boolean, default: false } })
const emit = defineEmits(['fechar'])

const dubladores = useDubladoresStore()
const dublagens = useDublagensStore()
const ui = useUiStore()
const { esperarFranquia } = useFranquiaDoDia()
const { juntarSemPerguntar } = useAcoesDublador({ nomeDe: (d) => d.nome, alvoDe: () => null })

const TITULOS = {
  apagar: { titulo: 'Apagar', explica: 'Não é pessoa: sai das obras e o ator fica "sem dublador identificado".' },
  juntar: { titulo: 'Juntar', explica: 'O nome certo já existe: as dublagens passam para ele e o cadastro errado sai.' },
  renomear: { titulo: 'Renomear', explica: 'O nome certo ainda não existe: o cadastro fica com o nome limpo.' },
  dividir: { titulo: 'Dividir', explica: 'Duas pessoas num nome: cada obra fica com as duas, com o mesmo papel e estúdio (a ficha não diz quem fez o quê).' },
  conferir: { titulo: 'Conferir à mão', explica: 'Duas pessoas num nome, número que pode ser de verdade, uma palavra só: abra e decida.' },
}

const plano = ref([])
const marcados = ref(new Set())
const situacao = ref({}) // id → 'fazendo' | 'feito' | 'erro: …'
const aplicando = ref(false)
const parar = ref(false)

watch(() => props.aberto, (aberto) => {
  if (!aberto || aplicando.value) return
  plano.value = planoDeConserto(dubladores.itens)
  marcados.value = new Set(plano.value.filter((p) => p.acao !== 'conferir').map((p) => p.id))
  situacao.value = {}
}, { immediate: true })

const grupos = computed(() => ACOES_DO_CONSERTO
  .map((acao) => ({ acao, ...TITULOS[acao], itens: plano.value.filter((p) => p.acao === acao) }))
  .filter((g) => g.itens.length))
const escolhidos = computed(() => plano.value.filter((p) => p.acao !== 'conferir' && marcados.value.has(p.id) && situacao.value[p.id] !== 'feito'))
const feitos = computed(() => Object.values(situacao.value).filter((s) => s === 'feito').length)

function alternar(id) {
  const novo = new Set(marcados.value)
  if (novo.has(id)) novo.delete(id)
  else novo.add(id)
  marcados.value = novo
}

// o depois de cada linha
const depoisDe = (p) => (p.acao === 'apagar' ? 'sai das obras' : p.acao === 'dividir' ? p.destinos.map((x) => x.nome).join(' + ') : p.destino ? p.destino.nome : '—')

async function fazer(p) {
  const d = dubladores.itens.find((x) => x.id === p.id) || { id: p.id, nome: p.nome, obras: p.obras }
  if (p.acao === 'apagar') {
    if (!(await dubladores.excluir(p.id))) throw new Error('não deu para apagar')
    return
  }
  if (p.acao === 'juntar') {
    const alvo = dubladores.itens.find((x) => x.id === String(p.destino.id ?? p.destino.local))
    if (!alvo) throw new Error('o cadastro certo não está mais na lista')
    if ((await juntarSemPerguntar(d, alvo)) === null) throw new Error('não deu para juntar')
    return
  }
  if (p.acao === 'dividir') {
    // as obras e as vozes adicionais vão para a 1ª pessoa; cada outra entra junto, nas mesmas obras
    const { obras = [], vozesAdicionais = [] } = await dublagens.carregarDadosDublador(p.id)
    const chaves = obras.filter((o) => o.atorId).map((o) => `${o.chave}|${o.atorId}`)
    const chavesVozes = vozesAdicionais.map((v) => v.chave).filter(Boolean)
    const [primeira, ...outras] = p.destinos
    const r = await dublagens.transferirDublagens(p.id, primeira, chaves, true)
    if (!r.ok) throw new Error(`não deu para passar para ${primeira.nome}`)
    for (const outra of outras) {
      const r2 = await dublagens.incluirJunto(primeira, outra, chaves, chavesVozes)
      if (!r2.ok) throw new Error(`não deu para incluir ${outra.nome} (${primeira.nome} já ficou com as obras)`)
    }
    await dubladores.excluir(p.id)
    return
  }
  // renomear: o mesmo id (mw-fulano) só troca o nome; outro id → as obras vão para o cadastro do nome certo
  if (p.destino.local === p.id) {
    const r = await dublagens.renomearPessoaLocal(p.id, p.destino.nome)
    if (!r.ok) throw new Error('não deu para renomear')
    dubladores.atualizar(p.id, { nome: p.destino.nome })
    return
  }
  const r = await dublagens.transferirDublagens(p.id, p.destino, true, true)
  if (!r.ok) throw new Error('não deu para passar as dublagens')
  await dubladores.excluir(p.id)
}

async function aplicar() {
  const lista = [...escolhidos.value]
  if (!lista.length || aplicando.value) return
  const contagem = ACOES_DO_CONSERTO.filter((a) => a !== 'conferir')
    .map((a) => [TITULOS[a].titulo.toLowerCase(), lista.filter((p) => p.acao === a).length]).filter(([, n]) => n)
    .map(([a, n]) => `${a} ${n}`).join(', ')
  if (!(await ui.confirmar({
    grupo: 'Consertar nomes',
    titulo: `Consertar ${plural(lista.length, 'cadastro', 'cadastros')}?`,
    mensagem: `Vai ${contagem}, um por vez, e você acompanha cada linha. Dá para parar no meio. Não dá para desfazer.`,
    confirmar: 'Consertar',
  }))) return
  aplicando.value = true
  parar.value = false
  try {
    for (const p of lista) {
      if (parar.value) break
      if (!(await esperarFranquia(() => parar.value))) break
      situacao.value = { ...situacao.value, [p.id]: 'fazendo' }
      try {
        await fazer(p)
        situacao.value = { ...situacao.value, [p.id]: 'feito' }
      } catch (erro) {
        situacao.value = { ...situacao.value, [p.id]: `erro: ${erro?.message || erro}` }
      }
    }
  } finally {
    aplicando.value = false
  }
  const erros = Object.values(situacao.value).filter((s) => String(s).startsWith('erro')).length
  ui.avisar(erros ? `${feitos.value} consertados; ${erros} com erro (veja na lista)` : `${feitos.value} consertados ✓`)
}

const rotuloDaSituacao = (s) => (s === 'fazendo' ? 'Fazendo…' : s === 'feito' ? 'Feito ✓' : s || '')
</script>

<template>
  <ModalBase :aberto="aberto" tamanho="g" rotulo="Consertar nomes" @fechar="aplicando ? null : emit('fechar')">
    <header class="d-grid gap-sx m-b-md">
      <h2 class="m-0">Consertar nomes</h2>
      <p class="m-0 txt-color-muted">
        Os dubladores com nome errado, com o que vai acontecer com cada um. Nada muda antes de você confirmar;
        depois, um por vez, com o resultado de cada linha.
      </p>
    </header>

    <EstadoVazio v-if="!plano.length" compacto titulo="Nenhum nome para consertar ✓" />

    <section v-for="g in grupos" :key="g.acao" class="d-grid gap-sx m-b-md">
      <h3 class="m-0">{{ g.titulo }} · {{ g.itens.length }}</h3>
      <small class="txt-color-muted">{{ g.explica }}</small>
      <ul class="lista-conserto d-grid gap-sx p-0 m-0">
        <li v-for="p in g.itens" :key="p.id" class="linha-conserto d-flex align-center gap-sm p-sm radius-default">
          <input
            v-if="g.acao !== 'conferir'"
            type="checkbox"
            :checked="marcados.has(p.id)"
            :disabled="aplicando || situacao[p.id] === 'feito'"
            :aria-label="`Consertar ${p.nome}`"
            @change="alternar(p.id)"
          />
          <div class="d-grid flex-1">
            <span>
              <RouterLink :to="rotaPessoa(p.id)" target="_blank"><code>{{ p.nome }}</code></RouterLink>
              <template v-if="g.acao !== 'conferir'"> → <b>{{ depoisDe(p) }}</b></template>
            </span>
            <small class="txt-color-muted">{{ p.motivo }} · {{ plural(p.obras, 'título', 'títulos') }}</small>
          </div>
          <small v-if="situacao[p.id]" class="situacao" :class="{ erro: String(situacao[p.id]).startsWith('erro') }">{{ rotuloDaSituacao(situacao[p.id]) }}</small>
        </li>
      </ul>
    </section>

    <CaixaAviso v-if="aplicando" tipo="info" titulo="Consertando…">{{ feitos }} de {{ feitos + escolhidos.length }} — pode parar quando quiser.</CaixaAviso>

    <div class="rodape-modal">
      <button v-if="aplicando" class="btn-secundario" type="button" @click="parar = true">Parar</button>
      <button v-else class="btn-secundario" type="button" @click="emit('fechar')">Fechar</button>
      <button class="btn-principal" type="button" :disabled="aplicando || !escolhidos.length" @click="aplicar">
        {{ aplicando ? 'Consertando…' : `Consertar ${escolhidos.length}` }}
      </button>
    </div>
  </ModalBase>
</template>

<style scoped>
.lista-conserto { list-style: none; }
.linha-conserto { background: rgba(255, 255, 255, 0.04); }
.linha-conserto a { color: inherit; text-decoration: underline; text-underline-offset: 2px; }
.linha-conserto a:hover { color: var(--gold); }
.situacao { white-space: nowrap; color: rgb(var(--alerta-sucesso-rgb)); }
.situacao.erro { color: rgb(var(--alerta-erro-rgb)); }
</style>
