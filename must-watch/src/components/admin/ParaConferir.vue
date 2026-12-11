<script setup>
/*
 * Admin → Auditoria → "Para conferir": as dublagens que entraram sozinhas (importação automática
 * ou em lote) e ainda não foram conferidas (dublagens/{obra}.revisao.status == 'automatica').
 * Abrir leva à aba Elenco: confira as vozes e toque em "marcar como conferida" (ou corrija antes).
 * Lê só ao tocar em "Ver": 1 contagem + até 50 documentos.
 */
import NomeDaObra from '@/components/admin/NomeDaObra.vue'
import { ref } from 'vue'
import { RouterLink } from 'vue-router'
import { useUiStore } from '@/stores/ui'
import { plural } from '@/utils/midia'
import { diaMesCurto as data } from '@/utils/datas'

const ui = useUiStore()
const resultado = ref(null)
const carregando = ref(false)

async function ver() {
  if (carregando.value) return
  carregando.value = true
  try {
    const { listarParaConferir } = await import('@/repositorios/dublagens/obra')
    resultado.value = await listarParaConferir(50)
  } catch (e) {
    ui.avisar(`Não deu para listar agora (${e?.message || e}).`, { icone: 'aviso' })
  } finally {
    carregando.value = false
  }
}
</script>

<template>
  <section class="cartao">
    <h2>Para conferir</h2>
    <p class="texto">
      Dublagens que entraram sozinhas (importação automática ou em lote) e ainda não foram conferidas. Abra, olhe as vozes
      na aba Elenco e marque como conferida — a página passa a mostrar o selo "Conferida".
    </p>

    <template v-if="resultado">
      <p class="dica">{{ resultado.total ? `${plural(resultado.total, 'dublagem para conferir', 'dublagens para conferir')}${resultado.total > resultado.itens.length ? ` (aqui as primeiras ${resultado.itens.length})` : ''}` : 'Nada para conferir ✓' }}</p>
      <ul v-if="resultado.itens.length" class="lista d-grid gap-sx">
        <li v-for="item in resultado.itens" :key="item.chave">
          <RouterLink class="item d-flex align-center justify-between gap-sx p-default radius-default" :to="{ name: 'detalhes', params: { tipo: item.tipo, id: item.id }, query: { aba: 'elenco' } }">
            <span class="d-grid">
              <strong><NomeDaObra :chave="item.chave" :titulo="item.titulo || item.pagina" /></strong>
              <small class="txt-color-muted">{{ item.tipo === 'serie' ? 'Série' : 'Filme' }} · {{ plural(item.vozes, 'personagem com voz', 'personagens com voz') }}<template v-if="item.em"> · desde {{ data(item.em) }}</template></small>
            </span>
            <span class="abrir">Abrir →</span>
          </RouterLink>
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
.item { border: 1px solid rgba(var(--cream-rgb), 0.07); background: rgba(var(--cream-rgb), 0.03); color: var(--cream); text-decoration: none; font-size: 0.8125rem; }
.item:hover { border-color: rgba(var(--gold-rgb), 0.45); }
.abrir { color: var(--gold); font-size: 0.75rem; font-weight: 700; white-space: nowrap; }
</style>
