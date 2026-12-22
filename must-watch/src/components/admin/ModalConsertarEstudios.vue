<script setup>
/*
 * "Consertar estúdios" (admin → Estúdios, 22/12/2026): os nomes que entraram como estúdio de uma versão da ficha sem
 * ser estúdio (utils/consertarEstudios.js) e viraram página falsa. Para cada um, o que fazer:
 *   corrigir — passa para o estúdio certo (a transferência do "Juntar estúdios": o nome fica como apelido)
 *   midia    — o nome vai para a mídia da versão ("Netflix", "Temporada 7"), a página falsa é desativada
 *   tirar    — não é estúdio: sai da versão e das vozes, a página falsa é desativada
 *   manter   — é estúdio de verdade (fica, e não volta a ser sugerido neste aparelho)
 * Os certos vêm marcados; os suspeitos (cara de título de filme), desmarcados. Um por vez, com o limite do dia e Parar.
 * Custo: cada obra que muda é ~1 leitura e ~2 gravações (a obra e o índice de cada voz).
 */
import { computed, ref, watch } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import ModalBase from '@/components/ModalBase.vue'
import CaixaAviso from '@/components/CaixaAviso.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import { ACOES, sugestoesDeConserto } from '@/utils/consertarEstudios'
import { plural } from '@/utils/numeros'
import { useEstudiosStore } from '@/stores/estudios'
import { useUiStore } from '@/stores/ui'
import { useFranquiaDoDia } from '@/composables/useFranquiaDoDia'

const props = defineProps({ aberto: { type: Boolean, default: false } })
const emit = defineEmits(['fechar'])

const estudios = useEstudiosStore()
const ui = useUiStore()
const { esperarFranquia } = useFranquiaDoDia()
// os que você disse serem estúdio de verdade não voltam como sugestão (neste aparelho)
const mantidos = useLocalStorage('mustwatch:estudios-de-verdade', [])

const TIPOS = {
  colado: { titulo: 'Texto da wiki colado no nome', explica: 'O nome do estúdio com a frase da página grudada.' },
  rotulo: { titulo: 'Rótulo da versão', explica: 'Temporada, fase, trailer: não é estúdio. Vai para a mídia da versão.' },
  canal: { titulo: 'Canal ou plataforma', explica: 'Onde passou, não quem dublou. Vai para a mídia da versão.' },
  suspeito: { titulo: 'Cara de título de filme', explica: 'Sem palavra de estúdio e com 1 obra. Confira: alguns são estúdios pequenos.' },
}

const itens = ref([]) // [{ estudio, tipo, acao, para, marcado }]
const situacao = ref({}) // id → 'fazendo' | 'feito' | 'erro: …'
const aplicando = ref(false)
const parar = ref(false)

watch(() => props.aberto, async (aberto) => {
  if (!aberto || aplicando.value) return
  await estudios.carregar()
  situacao.value = {}
  itens.value = sugestoesDeConserto(estudios.ordenados).filter((i) => !mantidos.value.includes(i.estudio.id))
}, { immediate: true })

const marcados = computed(() => itens.value.filter((i) => i.marcado && situacao.value[i.estudio.id] !== 'feito'))
const porTipo = computed(() => Object.keys(TIPOS)
  .map((tipo) => ({ tipo, ...TIPOS[tipo], itens: itens.value.filter((i) => i.tipo === tipo) }))
  .filter((t) => t.itens.length))
const feitos = computed(() => Object.values(situacao.value).filter((s) => s === 'feito').length)
const obrasDe = (lista) => lista.filter((i) => i.acao !== 'manter').reduce((n, i) => n + (Number(i.estudio.obras) || 0), 0)

async function consertar() {
  const lista = [...marcados.value]
  if (!lista.length || aplicando.value) return
  const obras = obrasDe(lista)
  if (!(await ui.confirmar({
    grupo: 'Consertar estúdios',
    titulo: `Consertar ${plural(lista.length, 'nome', 'nomes')}?`,
    mensagem: `Cerca de ${plural(obras, 'obra muda', 'obras mudam')} (~${plural(obras, 'leitura', 'leituras')} e ~${plural(obras * 2, 'gravação', 'gravações')}). Um por vez; dá para parar no meio. As páginas falsas são desativadas.`,
    confirmar: 'Consertar',
  }))) return
  aplicando.value = true
  parar.value = false
  try {
    for (const i of lista) {
      if (parar.value) break
      const id = i.estudio.id
      if (i.acao === 'manter') {
        mantidos.value = [...new Set([...mantidos.value, id])]
        situacao.value = { ...situacao.value, [id]: 'feito' }
        continue
      }
      if (!(await esperarFranquia(() => parar.value))) break
      situacao.value = { ...situacao.value, [id]: 'fazendo' }
      try {
        const r = i.acao === 'corrigir'
          ? await estudios.transferir(i.estudio, i.para, { desativarOrigem: true })
          : await estudios.limparFalso(i.estudio, i.acao)
        if (!r) throw new Error('não deu para gravar')
        situacao.value = { ...situacao.value, [id]: 'feito' }
      } catch (erro) {
        situacao.value = { ...situacao.value, [id]: `erro: ${erro?.message || erro}` }
      }
    }
  } finally {
    aplicando.value = false
  }
  const erros = Object.values(situacao.value).filter((s) => String(s).startsWith('erro')).length
  ui.avisar(erros ? `${feitos.value} consertados; ${erros} com erro (veja na lista)` : `${feitos.value} consertados ✓`)
}

const rotuloDaSituacao = (s) => (s === 'fazendo' ? 'Consertando…' : s === 'feito' ? 'Feito ✓' : s || '')
</script>

<template>
  <ModalBase :aberto="aberto" tamanho="g" rotulo="Consertar estúdios" @fechar="aplicando ? null : emit('fechar')">
    <header class="d-grid gap-sx m-b-md">
      <h2 class="m-0">Consertar estúdios</h2>
      <p class="m-0 txt-color-muted">
        Nomes que entraram como estúdio sem ser estúdio de dublagem e viraram página. Escolha o que fazer com cada um.
      </p>
    </header>

    <EstadoVazio v-if="!itens.length" compacto titulo="Nenhum estúdio para consertar ✓" />

    <section v-for="t in porTipo" :key="t.tipo" class="d-grid gap-sx m-b-md">
      <h3 class="m-0">{{ t.titulo }} · {{ t.itens.length }}</h3>
      <small class="txt-color-muted">{{ t.explica }}</small>
      <ul class="lista-consertar d-grid gap-sx p-0 m-0">
        <li v-for="i in t.itens" :key="i.estudio.id" class="linha-consertar d-grid gap-sx p-sm radius-default">
          <label class="d-flex align-center gap-sx">
            <input v-model="i.marcado" type="checkbox" :disabled="aplicando || situacao[i.estudio.id] === 'feito'" :aria-label="`Consertar ${i.estudio.nome}`" />
            <span class="txt-weight-bold nome-falso">{{ i.estudio.nome }}</span>
            <small class="txt-color-muted">{{ plural(i.estudio.obras || 0, 'obra', 'obras') }}</small>
            <small v-if="situacao[i.estudio.id]" class="situacao" :class="{ erro: String(situacao[i.estudio.id]).startsWith('erro') }">{{ rotuloDaSituacao(situacao[i.estudio.id]) }}</small>
          </label>
          <div class="d-flex flex-wrap gap-sx" role="radiogroup" :aria-label="`O que fazer com ${i.estudio.nome}`">
            <label v-for="(rotulo, acao) in ACOES" v-show="acao !== 'corrigir' || i.tipo === 'colado'" :key="acao" class="opcao-acao d-inline-flex align-center gap-sx p-sx radius-sx txt-size-sx">
              <input v-model="i.acao" type="radio" :name="`acao-${i.estudio.id}`" :value="acao" :disabled="aplicando || situacao[i.estudio.id] === 'feito'" />
              {{ acao === 'corrigir' ? `${rotulo}: ${i.para}` : rotulo }}
            </label>
          </div>
        </li>
      </ul>
    </section>

    <CaixaAviso v-if="aplicando" tipo="info" titulo="Consertando…">{{ feitos }} de {{ feitos + marcados.length }} — pode parar quando quiser.</CaixaAviso>

    <div class="rodape-modal">
      <button v-if="aplicando" class="btn-secundario" type="button" @click="parar = true">Parar</button>
      <button v-else class="btn-secundario" type="button" @click="emit('fechar')">Fechar</button>
      <button class="btn-principal" type="button" :disabled="aplicando || !marcados.length" @click="consertar">
        {{ aplicando ? 'Consertando…' : `Consertar ${marcados.length}` }}
      </button>
    </div>
  </ModalBase>
</template>

<style scoped>
.lista-consertar { list-style: none; }
.linha-consertar { background: rgba(255, 255, 255, 0.04); }
.nome-falso { overflow-wrap: anywhere; }
.opcao-acao { border: 1px solid rgba(var(--cream-rgb), 0.12); cursor: pointer; }
.situacao { margin-left: auto; white-space: nowrap; }
.situacao.erro { color: rgb(var(--alerta-erro-rgb)); }
</style>
