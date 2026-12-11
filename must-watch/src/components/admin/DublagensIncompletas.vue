<script setup>
/*
 * Admin → Auditoria → "Dublagens incompletas": os títulos com dublagem mas com buraco no elenco
 * principal (dublagens/{obra}.completude.i, guardado quando o admin abre o título —
 * components/titulo/CompletudeDublagem.vue). Por padrão esconde os já conferidos no DubLanet e os
 * que vieram de lá. Cada linha: abrir o título e "Buscar no DubLanet".
 * Lê só ao tocar em "Ver": 1 contagem + até 100 documentos.
 */
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { useUiStore } from '@/stores/ui'
import { plural } from '@/utils/midia'
import { dataNumerica } from '@/utils/datas'
import { urlBuscaDublanet, DUBLANET_NOME } from '@/utils/fichaDublanet'

const ui = useUiStore()
const resultado = ref(null)
const carregando = ref(false)
const mostrarConferidas = ref(false)

const conferida = (item) => Boolean(item.dublanetConferido) || item.fonte === DUBLANET_NOME
// as que mais faltam primeiro (proporção sem voz)
const itens = computed(() => (resultado.value?.itens || [])
  .filter((item) => mostrarConferidas.value || !conferida(item))
  .sort((a, b) => (a.com / (a.total || 1)) - (b.com / (b.total || 1))))
const escondidas = computed(() => (resultado.value?.itens || []).filter(conferida).length)

async function ver() {
  if (carregando.value) return
  carregando.value = true
  try {
    const { listarIncompletas } = await import('@/repositorios/dublagens/obra')
    const r = await listarIncompletas(100)
    // a obra sem título guardado: o do TMDB (de graça, em cache), para a tela e para a busca no DubLanet
    const { tituloDaObra } = await import('@/services/tmdb/tituloDaObra')
    await Promise.all(r.itens.filter((i) => !i.titulo).map(async (i) => { i.titulo = (await tituloDaObra(i.chave)) || i.chave }))
    resultado.value = r
  } catch (e) {
    ui.avisar(`Não deu para listar agora (${e?.message || e}).`, { icone: 'aviso' })
  } finally {
    carregando.value = false
  }
}
</script>

<template>
  <section class="cartao">
    <h2>Dublagens incompletas</h2>
    <p class="texto">
      Títulos com dublagem, mas com gente do elenco principal sem voz. A lista se forma conforme você abre os títulos
      (o topo de cada um mostra "Dublagem X de Y"). Confira no DubLanet e importe a ficha, ou marque "Conferi no DubLanet" lá no título.
    </p>

    <template v-if="resultado">
      <p class="dica">
        {{ resultado.total ? plural(resultado.total, 'dublagem incompleta', 'dublagens incompletas') : 'Nenhuma incompleta ✓' }}
        <template v-if="resultado.total > resultado.itens.length"> (aqui as primeiras {{ resultado.itens.length }})</template>
        <template v-if="escondidas"> ·
          <button class="link" type="button" @click="mostrarConferidas = !mostrarConferidas">
            {{ mostrarConferidas ? 'esconder' : 'mostrar' }} {{ plural(escondidas, 'já conferida', 'já conferidas') }} no DubLanet
          </button>
        </template>
      </p>
      <ul v-if="itens.length" class="lista d-grid gap-sx">
        <li v-for="item in itens" :key="item.chave" class="item d-flex align-center justify-between gap-sx p-default radius-default">
          <RouterLink class="d-grid" :to="{ name: 'detalhes', params: { tipo: item.tipo, id: item.id }, query: { aba: 'elenco' } }">
            <strong>{{ item.titulo }}</strong>
            <small class="txt-color-muted">
              {{ item.tipo === 'serie' ? 'Série' : 'Filme' }} · {{ item.com }} de {{ item.total }} com voz
              <template v-if="item.dublanetConferido"> · conferida no DubLanet em {{ dataNumerica(item.dublanetConferido) }}</template>
              <template v-else-if="item.fonte === DUBLANET_NOME"> · veio do DubLanet</template>
            </small>
          </RouterLink>
          <a class="abrir" :href="urlBuscaDublanet(item.titulo)" target="_blank" rel="noopener">Buscar no DubLanet</a>
        </li>
      </ul>
    </template>

    <div class="acoes">
      <button class="btn-secundario" type="button" :disabled="carregando" @click="ver">
        {{ carregando ? 'Carregando…' : resultado ? 'Atualizar' : 'Ver' }}
      </button>
    </div>
  </section>
</template>

<style scoped>
.lista { margin: 16px 0 0; padding: 0; list-style: none; }
.item { border: 1px solid rgba(var(--cream-rgb), 0.07); background: rgba(var(--cream-rgb), 0.03); font-size: 0.8125rem; }
.item a { color: var(--cream); text-decoration: none; }
.item:hover { border-color: rgba(var(--gold-rgb), 0.45); }
.item .abrir { color: var(--gold); font-size: 0.75rem; font-weight: 700; white-space: nowrap; text-decoration: underline; }
</style>
