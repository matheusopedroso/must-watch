<script setup>
/*
 * Admin → Auditoria: marca a origem dos vínculos de dublagem antigos (sem `origem`).
 * "Analisar" só conta (1 leitura da coleção dublagens); "Aplicar" grava em lote.
 */
import { ref } from 'vue'
import { marcarOrigemVinculosAntigosFirebase } from '@/services/firebase'
import { useUiStore } from '@/stores/ui'

const ui = useUiStore()
const totais = ref(null)
const ocupado = ref(false)
const falhas = ref([]) // obras que o Firestore recusou (id + mensagem)

async function analisar(aplicar = false) {
  if (ocupado.value) return
  if (aplicar && !(await ui.confirmar({
    grupo: 'Origem dos vínculos',
    titulo: 'Marcar a origem dos vínculos antigos?',
    mensagem: `${totais.value.wiki} vínculos em obras importadas da wiki viram "wiki" e ${totais.value.manual} sem fonte viram "manual". Vínculos que já têm origem não mudam.`,
    confirmar: 'Aplicar',
  }))) return
  ocupado.value = true
  try {
    const r = await marcarOrigemVinculosAntigosFirebase({ simular: !aplicar })
    if (!r) throw new Error('sem conexão')
    if (aplicar) {
      falhas.value = r.falhas || []
      totais.value = null
      ui.avisar(falhas.value.length
        ? `Origem marcada; ${falhas.value.length} ${falhas.value.length === 1 ? 'obra não gravou' : 'obras não gravaram'} (veja abaixo)`
        : 'Origem marcada em todos os vínculos ✓')
    } else totais.value = r
  } catch (e) {
    ui.avisar(`Não foi possível ${aplicar ? 'aplicar' : 'analisar'} (${e?.message || e})`)
  } finally {
    ocupado.value = false
  }
}
</script>

<template>
  <section class="cartao">
    <h2>Origem dos vínculos antigos</h2>
    <p class="texto">
      Vínculos de dublagem cadastrados antes do campo de origem. Os de obras importadas da wiki
      viram <b>wiki</b>; os de obras sem fonte, <b>manual</b>. É uma estimativa: algo adicionado à mão
      numa obra importada também conta como wiki.
    </p>
    <p v-if="totais" class="texto">
      <template v-if="totais.wiki + totais.manual">
        {{ totais.wiki + totais.manual }} vínculos sem origem em {{ totais.obras }} obras:
        {{ totais.wiki }} wiki · {{ totais.manual }} manual.
      </template>
      <template v-else>Nenhum vínculo sem origem. ✓</template>
    </p>
    <div v-if="falhas.length" class="falhas">
      <p class="texto">Obras que não gravaram (o resto foi aplicado):</p>
      <ul>
        <li v-for="f in falhas" :key="f.id"><b>{{ f.id }}</b>: {{ f.erro }}</li>
      </ul>
    </div>
    <div class="acoes-origem">
      <button class="btn-secundario" type="button" :disabled="ocupado" @click="analisar(false)">
        {{ ocupado && !totais ? 'Analisando…' : 'Analisar' }}
      </button>
      <button
        v-if="totais && totais.wiki + totais.manual"
        class="btn-principal"
        type="button"
        :disabled="ocupado"
        @click="analisar(true)"
      >{{ ocupado ? 'Aplicando…' : 'Aplicar' }}</button>
    </div>
  </section>
</template>

<style scoped>
.acoes-origem { display: flex; gap: 8px; }
.falhas ul { margin: 0 0 16px; padding-left: 16px; color: #d98a78; font-size: 12px; line-height: 1.6; max-height: 200px; overflow-y: auto; word-break: break-word; }
.falhas b { color: var(--cream); }
</style>
