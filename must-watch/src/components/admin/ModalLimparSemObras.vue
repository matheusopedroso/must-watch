<script setup>
/*
 * "Limpar sem obras" (admin, filtro "Sem obras" da tela Dubladores; 21/12/2026). Os candidatos vêm do índice da
 * Busca (0 títulos), mas ele não conta vozes adicionais e é de domingo: "Conferir" lê o documento de cada um
 * (1 leitura por pessoa, direto do banco: um erro de leitura nunca vira "pode apagar") e os créditos de
 * direção/tradução (1–2 leituras ao todo). Só o grupo "Pode apagar" tem caixa de marcar; nada sai antes de
 * confirmar, e sai um por vez (dubladores.excluir), com o limite do dia (esperarFranquia) e o botão Parar.
 * Logo antes de apagar, cada um é conferido de novo (1 leitura): quem ganhou obra nesse meio-tempo é pulado.
 * A regra: utils/limparSemObras.js.
 */
import { computed, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import ModalBase from '@/components/ModalBase.vue'
import CaixaAviso from '@/components/CaixaAviso.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import { GRUPOS_SEM_OBRAS, candidatosSemObras, motivoParaFicar } from '@/utils/limparSemObras'
import { rotaPessoa } from '@/utils/rotasPessoa'
import { plural } from '@/utils/numeros'
import { useDubladoresStore } from '@/stores/dubladores'
import { useUiStore } from '@/stores/ui'
import { useFranquiaDoDia } from '@/composables/useFranquiaDoDia'

const props = defineProps({ aberto: { type: Boolean, default: false } })
const emit = defineEmits(['fechar'])

const dubladores = useDubladoresStore()
const ui = useUiStore()
const { esperarFranquia } = useFranquiaDoDia()

const TITULOS = {
  apagar: { titulo: 'Pode apagar', explica: 'Nenhuma obra, voz adicional ou crédito de direção/tradução: o cadastro sobrou.' },
  obras: { titulo: 'Fica: tem obras', explica: 'O índice é de domingo; o cadastro já tem obras. Some do filtro na próxima atualização.' },
  vozes: { titulo: 'Fica: só vozes adicionais', explica: 'O índice da Busca não conta as vozes adicionais.' },
  creditos: { titulo: 'Fica: direção ou tradução', explica: 'Aparece nas fichas como diretor(a) ou tradutor(a).' },
  erro: { titulo: 'Não deu para conferir', explica: 'A leitura falhou: fica como está. Confira de novo depois.' },
}

const candidatos = ref([])
const resultado = ref({}) // id → 'apagar' | motivo
const conferindo = ref(false)
const conferidos = ref(0)
const marcados = ref(new Set())
const situacao = ref({}) // id → 'fazendo' | 'feito' | 'erro: …'
const aplicando = ref(false)
const parar = ref(false)

watch(() => props.aberto, (aberto) => {
  if (!aberto || aplicando.value || conferindo.value) return
  candidatos.value = candidatosSemObras(dubladores.itens)
  resultado.value = {}
  conferidos.value = 0
  marcados.value = new Set()
  situacao.value = {}
}, { immediate: true })

let leitores = null // { repo, creditosDe }: carregados no "Conferir"
async function carregarLeitores() {
  if (!leitores) {
    const [repo, { carregarCreditosFicha }] = await Promise.all([import('@/repositorios/dublagens/dubladores'), import('@/repositorios/indices')])
    leitores = { repo, creditosDe: carregarCreditosFicha }
  }
  return leitores
}

async function conferirUm(d, { repo, creditosDe }) {
  try {
    const { obras = [], vozesAdicionais = [] } = await repo.carregarPerfilEDublagensDoDublador(d.id)
    const creditos = obras.length || vozesAdicionais.length ? null : await creditosDe(d.nome)
    return motivoParaFicar({ obras, vozesAdicionais, creditos }) || 'apagar'
  } catch (erro) {
    return motivoParaFicar({ erro: erro?.message || String(erro) })
  }
}

async function conferir() {
  if (conferindo.value || !candidatos.value.length) return
  conferindo.value = true
  conferidos.value = 0
  try {
    const ler = await carregarLeitores()
    const novo = {}
    // de 4 em 4: cada um é 1 leitura; os créditos ficam na memória da sessão depois da 1ª parte
    for (let i = 0; i < candidatos.value.length; i += 4) {
      const lote = candidatos.value.slice(i, i + 4)
      const motivos = await Promise.all(lote.map((d) => conferirUm(d, ler)))
      lote.forEach((d, j) => { novo[d.id] = motivos[j] })
      conferidos.value += lote.length
      resultado.value = { ...novo }
    }
    marcados.value = new Set(Object.keys(novo).filter((id) => novo[id] === 'apagar'))
  } finally {
    conferindo.value = false
  }
}

const conferido = computed(() => Object.keys(resultado.value).length > 0 && !conferindo.value)
const grupos = computed(() => GRUPOS_SEM_OBRAS
  .map((g) => ({ id: g, ...TITULOS[g], itens: candidatos.value.filter((d) => resultado.value[d.id] === g) }))
  .filter((g) => g.itens.length))
const escolhidos = computed(() => candidatos.value.filter((d) => resultado.value[d.id] === 'apagar' && marcados.value.has(d.id) && situacao.value[d.id] !== 'feito'))
const feitos = computed(() => Object.values(situacao.value).filter((s) => s === 'feito').length)

function alternar(id) {
  const novo = new Set(marcados.value)
  if (novo.has(id)) novo.delete(id)
  else novo.add(id)
  marcados.value = novo
}

async function apagar() {
  const lista = [...escolhidos.value]
  if (!lista.length || aplicando.value) return
  if (!(await ui.confirmar({
    grupo: 'Limpar sem obras',
    titulo: `Apagar ${plural(lista.length, 'cadastro', 'cadastros')}?`,
    mensagem: `Um por vez (cada um é conferido de novo antes: ${plural(lista.length, 'leitura', 'leituras')}), cerca de ${plural(lista.length * 2, 'gravação', 'gravações')} ao todo, e você acompanha cada linha. Dá para parar no meio. Não dá para desfazer.`,
    confirmar: 'Apagar',
  }))) return
  aplicando.value = true
  parar.value = false
  try {
    for (const d of lista) {
      if (parar.value) break
      if (!(await esperarFranquia(() => parar.value))) break
      situacao.value = { ...situacao.value, [d.id]: 'fazendo' }
      try {
        const agora = await conferirUm(d, await carregarLeitores())
        if (agora !== 'apagar') {
          situacao.value = { ...situacao.value, [d.id]: `pulado: ${TITULOS[agora].titulo.replace(/^Fica: /, '').toLowerCase()}` }
          continue
        }
        if (!(await dubladores.excluir(d.id))) throw new Error('não deu para apagar')
        situacao.value = { ...situacao.value, [d.id]: 'feito' }
      } catch (erro) {
        situacao.value = { ...situacao.value, [d.id]: `erro: ${erro?.message || erro}` }
      }
    }
  } finally {
    aplicando.value = false
  }
  const erros = Object.values(situacao.value).filter((s) => String(s).startsWith('erro')).length
  const extra = [erros && `${erros} com erro`, pulados.value && `${pulados.value} pulados (ganharam obra)`].filter(Boolean).join('; ')
  ui.avisar(extra ? `${feitos.value} apagados; ${extra} — veja na lista` : `${feitos.value} apagados ✓`)
}

const rotuloDaSituacao = (s) => (s === 'fazendo' ? 'Apagando…' : s === 'feito' ? 'Apagado ✓' : s || '')
const pulados = computed(() => Object.values(situacao.value).filter((s) => String(s).startsWith('pulado')).length)
</script>

<template>
  <ModalBase :aberto="aberto" tamanho="g" rotulo="Limpar sem obras" @fechar="aplicando || conferindo ? null : emit('fechar')">
    <header class="d-grid gap-sx m-b-md">
      <h2 class="m-0">Limpar sem obras</h2>
      <p class="m-0 txt-color-muted">
        {{ plural(candidatos.length, 'cadastro aparece', 'cadastros aparecem') }} sem nenhum título no índice da Busca.
        "Conferir" olha cada um de verdade ({{ plural(candidatos.length, 'leitura', 'leituras') }}) antes de sugerir apagar.
      </p>
    </header>

    <EstadoVazio v-if="!candidatos.length" compacto titulo="Nenhum cadastro sem obras ✓" />

    <CaixaAviso v-if="conferindo" tipo="info" titulo="Conferindo…">{{ conferidos }} de {{ candidatos.length }}</CaixaAviso>

    <template v-if="conferido">
      <section v-for="g in grupos" :key="g.id" class="d-grid gap-sx m-b-md">
        <h3 class="m-0">{{ g.titulo }} · {{ g.itens.length }}</h3>
        <small class="txt-color-muted">{{ g.explica }}</small>
        <ul class="lista-limpeza d-grid gap-sx p-0 m-0">
          <li v-for="d in g.itens" :key="d.id" class="linha-limpeza d-flex align-center gap-sm p-sm radius-default">
            <input
              v-if="g.id === 'apagar'"
              type="checkbox"
              :checked="marcados.has(d.id)"
              :disabled="aplicando || situacao[d.id] === 'feito'"
              :aria-label="`Apagar ${d.nome}`"
              @change="alternar(d.id)"
            />
            <RouterLink class="flex-1" :to="rotaPessoa(d.id)" target="_blank">{{ d.nome }}</RouterLink>
            <small v-if="situacao[d.id]" class="situacao" :class="{ erro: String(situacao[d.id]).startsWith('erro') }">{{ rotuloDaSituacao(situacao[d.id]) }}</small>
          </li>
        </ul>
      </section>
    </template>

    <CaixaAviso v-if="aplicando" tipo="info" titulo="Apagando…">{{ feitos }} de {{ feitos + escolhidos.length }} — pode parar quando quiser.</CaixaAviso>

    <div class="rodape-modal">
      <button v-if="aplicando" class="btn-secundario" type="button" @click="parar = true">Parar</button>
      <button v-else class="btn-secundario" type="button" :disabled="conferindo" @click="emit('fechar')">Fechar</button>
      <button v-if="!conferido" class="btn-principal" type="button" :disabled="conferindo || !candidatos.length" @click="conferir">
        {{ conferindo ? 'Conferindo…' : 'Conferir' }}
      </button>
      <button v-else class="btn-principal" type="button" :disabled="aplicando || !escolhidos.length" @click="apagar">
        {{ aplicando ? 'Apagando…' : `Apagar ${escolhidos.length}` }}
      </button>
    </div>
  </ModalBase>
</template>

<style scoped>
.lista-limpeza { list-style: none; }
.linha-limpeza { background: rgba(255, 255, 255, 0.04); }
.linha-limpeza a { color: inherit; text-decoration: underline; text-underline-offset: 2px; }
.situacao { white-space: nowrap; }
.situacao.erro { color: rgb(var(--alerta-erro-rgb)); }
</style>
