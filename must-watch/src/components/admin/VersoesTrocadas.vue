<script setup>
/*
 * Admin → Auditoria → "Versões trocadas": obras estragadas pela importação que trocava a ficha
 * (até 27/10). Uma 2ª versão importada substituía a da wiki, e os dubladores da wiki ficaram na
 * versão do estúdio novo. A lista sai da rotina de domingo, junto com a fila de versões
 * (indices/versoesPendentes.trocadas): 1 leitura, só ao tocar no botão.
 * "Consertar" relê a obra e devolve o estúdio como versão própria (stores/dublagens.js →
 * consertarVersoes). As consertadas ficam anotadas neste aparelho até a próxima lista.
 */
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { useLocalStorage } from '@vueuse/core'
import { carregarVersoesPendentes } from '@/repositorios/indices'
import { useDublagensStore } from '@/stores/dublagens'
import { useUiStore } from '@/stores/ui'
import { plural } from '@/utils/midia'

const dublagens = useDublagensStore()
const ui = useUiStore()
const feitas = useLocalStorage('mustwatch:versoes-trocadas-feitas', {}) // chave -> data da lista em que foi consertada

const lista = ref(null)
const geradaEm = ref(0)
const carregando = ref(false)
const consertando = ref('')

const pendentes = computed(() => (lista.value || []).filter((o) => feitas.value[o.c] !== geradaEm.value))
const quando = computed(() => (geradaEm.value ? new Date(geradaEm.value).toLocaleDateString('pt-BR') : ''))
const rotaDe = (chave) => {
  const [tipo, id] = String(chave).split(':')
  return { name: 'detalhes', params: { tipo, id }, query: { aba: 'elenco' } }
}

async function ver() {
  if (carregando.value) return
  carregando.value = true
  try {
    const doc = await carregarVersoesPendentes()
    if (!Array.isArray(doc?.trocadas)) {
      ui.avisar('A lista ainda não foi gerada: ela sai na rotina de domingo (ou forçando o agendamento no Cloud Scheduler).', { icone: 'aviso' })
      return
    }
    lista.value = doc.trocadas
    geradaEm.value = Number(doc.atualizadoEm) || 0
  } catch (erro) {
    ui.avisar(`Não foi possível ler a lista (${erro?.message || erro})`, { icone: 'aviso' })
  } finally {
    carregando.value = false
  }
}

async function consertar(obra) {
  if (consertando.value) return
  consertando.value = obra.c
  try {
    const r = await dublagens.consertarVersoes(obra.c)
    feitas.value = { ...feitas.value, [obra.c]: geradaEm.value }
    ui.avisar(r.nada
      ? `${obra.t}: já estava certa`
      : `${obra.t}: ${r.estudios.join(', ')} voltou como versão (${plural(r.vozes, 'voz', 'vozes')}). Use "Puxar da wiki" na ficha para completar direção e tradução.`)
  } catch (erro) {
    ui.avisar(`Não deu para consertar ${obra.t} (${erro?.message || erro})`, { icone: 'aviso' })
  } finally {
    consertando.value = ''
  }
}
</script>

<template>
  <section class="cartao">
    <h2>Versões trocadas</h2>
    <p class="texto">
      Obras em que uma 2ª dublagem importada substituiu a da wiki, em vez de somar: os dubladores de um estúdio ficaram
      na versão de outro. "Consertar" devolve o estúdio deles como versão própria.
    </p>

    <div v-if="lista" class="d-grid gap-default">
      <p class="dica">
        {{ plural(pendentes.length, 'obra para consertar', 'obras para consertar') }}<template v-if="quando"> (lista de {{ quando }})</template>
      </p>
      <p v-if="!pendentes.length" class="tudo-certo">Nenhuma versão trocada ✓</p>
      <ul v-else class="trocadas d-grid gap-sx">
        <li v-for="o in pendentes" :key="o.c" class="trocada d-flex flex-wrap align-center justify-between gap-sx p-default radius-default">
          <span class="d-grid">
            <RouterLink class="obra" :to="rotaDe(o.c)">{{ o.t }}</RouterLink>
            <small class="txt-color-muted">falta na ficha: {{ o.e.join(', ') }} · {{ plural(o.n, 'voz', 'vozes') }}</small>
          </span>
          <button class="btn-secundario" type="button" :disabled="Boolean(consertando)" @click="consertar(o)">
            {{ consertando === o.c ? 'Consertando…' : 'Consertar' }}
          </button>
        </li>
      </ul>
    </div>

    <div class="acoes">
      <button class="btn-secundario" type="button" :disabled="carregando" @click="ver">
        {{ carregando ? 'Lendo…' : lista ? 'Ler de novo' : 'Ver a lista' }}
      </button>
    </div>
  </section>
</template>

<style scoped>
.trocadas { margin: 0; padding: 0; list-style: none; }
.trocada { background: rgba(var(--erro-rgb), 0.08); border: 1px solid rgba(var(--erro-rgb), 0.3); }
.obra { color: var(--cream); font-weight: 700; font-size: 13px; }
.tudo-certo { margin: 0; color: var(--teal); font-size: 13px; }
</style>
