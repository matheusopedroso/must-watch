<script setup>
/*
 * "Juntar estúdios" (admin → Estúdios, 21/12/2026): os grupos que o app sugere (utils/juntarEstudios.js) —
 * grafia (marcados) e "um nome é o começo do outro" (desmarcados: pode ser outra empresa). Em cada grupo, o
 * admin escolhe qual nome fica. Juntar = a transferência que já existe (stores/estudios → transferir, desativando
 * a origem), que troca o nome nas obras e deixa o apelido: a próxima importação com o nome antigo grava o atual,
 * e a página do estúdio mostra "Nome anterior". Um grupo por vez, com o limite do dia (esperarFranquia) e Parar.
 * Custo: cada obra que muda é ~1 leitura e ~2 gravações (a obra e o índice de cada voz).
 */
import { computed, ref, watch } from 'vue'
import ModalBase from '@/components/ModalBase.vue'
import CaixaAviso from '@/components/CaixaAviso.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import { gruposParaJuntar } from '@/utils/juntarEstudios'
import { plural } from '@/utils/numeros'
import { useEstudiosStore } from '@/stores/estudios'
import { useUiStore } from '@/stores/ui'
import { useFranquiaDoDia } from '@/composables/useFranquiaDoDia'

const props = defineProps({ aberto: { type: Boolean, default: false } })
const emit = defineEmits(['fechar'])

const estudios = useEstudiosStore()
const ui = useUiStore()
const { esperarFranquia } = useFranquiaDoDia()

const TITULOS = {
  grafia: { titulo: 'Mesmo nome, escrito diferente', explica: 'Maiúscula, acento, espaço, "Brasil/Brazil", plural ou o resto da wiki colado no nome.' },
  parecido: { titulo: 'Um nome é o começo do outro', explica: 'Pode ser o mesmo estúdio ou outra empresa: confira antes de marcar.' },
}

const grupos = ref([]) // [{ chave, tipo, membros, ficaId, marcado, obrasQueMudam }]
const situacao = ref({}) // chave → 'fazendo' | 'feito' | 'erro: …'
const aplicando = ref(false)
const parar = ref(false)

watch(() => props.aberto, async (aberto) => {
  if (!aberto || aplicando.value) return
  await estudios.carregar()
  situacao.value = {}
  grupos.value = gruposParaJuntar(estudios.ordenados).map((g) => ({
    chave: [g.ficar, ...g.sair].map((e) => e.id).sort().join('+'),
    tipo: g.tipo, marcado: g.marcado, membros: [g.ficar, ...g.sair], ficaId: g.ficar.id,
  }))
}, { immediate: true })

const sairDe = (g) => g.membros.filter((e) => e.id !== g.ficaId)
const ficaDe = (g) => g.membros.find((e) => e.id === g.ficaId)
const obrasQueMudam = (g) => sairDe(g).reduce((n, e) => n + (Number(e.obras) || 0), 0)
const marcados = computed(() => grupos.value.filter((g) => g.marcado && situacao.value[g.chave] !== 'feito'))
const porTipo = computed(() => ['grafia', 'parecido']
  .map((tipo) => ({ tipo, ...TITULOS[tipo], grupos: grupos.value.filter((g) => g.tipo === tipo) }))
  .filter((t) => t.grupos.length))
const feitos = computed(() => Object.values(situacao.value).filter((s) => s === 'feito').length)

async function juntar() {
  const lista = [...marcados.value]
  if (!lista.length || aplicando.value) return
  const obras = lista.reduce((n, g) => n + obrasQueMudam(g), 0)
  if (!(await ui.confirmar({
    grupo: 'Juntar estúdios',
    titulo: `Juntar ${plural(lista.length, 'grupo', 'grupos')}?`,
    mensagem: `Cerca de ${plural(obras, 'obra muda', 'obras mudam')} de estúdio (~${plural(obras, 'leitura', 'leituras')} e ~${plural(obras * 2, 'gravação', 'gravações')}). Um grupo por vez; dá para parar no meio. O nome antigo fica como apelido do que ficou.`,
    confirmar: 'Juntar',
  }))) return
  aplicando.value = true
  parar.value = false
  try {
    for (const g of lista) {
      if (parar.value) break
      if (!(await esperarFranquia(() => parar.value))) break
      situacao.value = { ...situacao.value, [g.chave]: 'fazendo' }
      try {
        for (const origem of sairDe(g)) {
          const r = await estudios.transferir(origem, ficaDe(g).nome, { desativarOrigem: true })
          if (!r) throw new Error(`não deu para passar ${origem.nome}`)
        }
        situacao.value = { ...situacao.value, [g.chave]: 'feito' }
      } catch (erro) {
        situacao.value = { ...situacao.value, [g.chave]: `erro: ${erro?.message || erro}` }
      }
    }
  } finally {
    aplicando.value = false
  }
  const erros = Object.values(situacao.value).filter((s) => String(s).startsWith('erro')).length
  ui.avisar(erros ? `${feitos.value} juntados; ${erros} com erro (veja na lista)` : `${feitos.value} juntados ✓`)
}

const rotuloDaSituacao = (s) => (s === 'fazendo' ? 'Juntando…' : s === 'feito' ? 'Juntado ✓' : s || '')
</script>

<template>
  <ModalBase :aberto="aberto" tamanho="g" rotulo="Juntar estúdios" @fechar="aplicando ? null : emit('fechar')">
    <header class="d-grid gap-sx m-b-md">
      <h2 class="m-0">Juntar estúdios</h2>
      <p class="m-0 txt-color-muted">
        Nomes que parecem o mesmo estúdio. Em cada grupo, escolha o nome que fica: as obras dos outros passam para ele e
        os nomes antigos viram apelido (a próxima importação já grava o certo).
      </p>
    </header>

    <EstadoVazio v-if="!grupos.length" compacto titulo="Nenhum estúdio para juntar ✓" />

    <section v-for="t in porTipo" :key="t.tipo" class="d-grid gap-sx m-b-md">
      <h3 class="m-0">{{ t.titulo }} · {{ t.grupos.length }}</h3>
      <small class="txt-color-muted">{{ t.explica }}</small>
      <ul class="lista-juntar d-grid gap-sx p-0 m-0">
        <li v-for="g in t.grupos" :key="g.chave" class="linha-juntar d-grid gap-sx p-sm radius-default">
          <label class="d-flex align-center gap-sx">
            <input v-model="g.marcado" type="checkbox" :disabled="aplicando || situacao[g.chave] === 'feito'" :aria-label="`Juntar o grupo de ${ficaDe(g).nome}`" />
            <span class="txt-weight-bold">{{ ficaDe(g).nome }}</span>
            <small class="txt-color-muted">fica · {{ plural(obrasQueMudam(g), 'obra muda', 'obras mudam') }}</small>
            <small v-if="situacao[g.chave]" class="situacao" :class="{ erro: String(situacao[g.chave]).startsWith('erro') }">{{ rotuloDaSituacao(situacao[g.chave]) }}</small>
          </label>
          <div class="d-flex flex-wrap gap-sx" role="radiogroup" :aria-label="`Qual nome fica no grupo de ${ficaDe(g).nome}`">
            <label v-for="e in g.membros" :key="e.id" class="opcao-nome d-inline-flex align-center gap-sx p-sx radius-sx txt-size-sx">
              <input v-model="g.ficaId" type="radio" :name="g.chave" :value="e.id" :disabled="aplicando || situacao[g.chave] === 'feito'" />
              {{ e.nome }} <span class="txt-color-muted">({{ e.obras || 0 }})</span>
            </label>
          </div>
        </li>
      </ul>
    </section>

    <CaixaAviso v-if="aplicando" tipo="info" titulo="Juntando…">{{ feitos }} de {{ feitos + marcados.length }} — pode parar quando quiser.</CaixaAviso>

    <div class="rodape-modal">
      <button v-if="aplicando" class="btn-secundario" type="button" @click="parar = true">Parar</button>
      <button v-else class="btn-secundario" type="button" @click="emit('fechar')">Fechar</button>
      <button class="btn-principal" type="button" :disabled="aplicando || !marcados.length" @click="juntar">
        {{ aplicando ? 'Juntando…' : `Juntar ${marcados.length}` }}
      </button>
    </div>
  </ModalBase>
</template>

<style scoped>
.lista-juntar { list-style: none; }
.linha-juntar { background: rgba(255, 255, 255, 0.04); }
.opcao-nome { border: 1px solid rgba(var(--cream-rgb), 0.12); cursor: pointer; }
.situacao { margin-left: auto; white-space: nowrap; }
.situacao.erro { color: rgb(var(--alerta-erro-rgb)); }
</style>
