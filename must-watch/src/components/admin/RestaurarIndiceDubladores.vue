<script setup>
/*
 * Admin → Base de dados → "Restaurar índice dos dubladores": devolve a cada dublador as obras que
 * sumiram da página dele, a partir da cópia de domingo — só as que a obra ainda confirma hoje
 * (functions/restaurarIndice.js). "Conferir" só calcula; "Restaurar" grava (1 gravação por dublador).
 * Cada um lê as coleções dublagens/ e dubladores/ uma vez (alguns milhares de leituras).
 */
import { ref } from 'vue'
import { chamarFuncaoFirebase } from '@/services/firebase/base'
import { useUiStore } from '@/stores/ui'
import { plural } from '@/utils/midia'

const ui = useUiStore()
const ocupado = ref('')
const resultado = ref(null)

async function rodar(gravar) {
  if (ocupado.value) return
  if (gravar && !(await ui.confirmar({ titulo: 'Restaurar o índice?', mensagem: `${plural(resultado.value?.dubladores || 0, 'dublador', 'dubladores')} voltam a ter as obras da cópia de domingo que a obra ainda confirma.`, confirmar: 'Restaurar' }))) return
  ocupado.value = gravar ? 'Restaurando…' : 'Conferindo…'
  try {
    resultado.value = await chamarFuncaoFirebase('restaurarIndiceDubladores', { gravar })
    if (gravar) ui.avisar(`${plural(resultado.value.entradas, 'obra voltou', 'obras voltaram')} para ${plural(resultado.value.dubladores, 'dublador', 'dubladores')} ✓`)
  } catch (erro) {
    ui.avisar(erro?.message || 'Não deu para rodar agora.', { icone: 'aviso' })
  } finally {
    ocupado.value = ''
  }
}
</script>

<template>
  <section class="cartao d-grid gap-sx">
    <h2 class="m-0">Restaurar índice dos dubladores</h2>
    <p class="texto m-0">
      Devolve a cada dublador as obras que sumiram da página dele, a partir da última cópia de segurança (domingo).
      Só volta o que a obra ainda confirma hoje: quem foi tirado ou transferido depois não volta.
    </p>
    <div v-if="resultado" class="d-grid gap-sx">
      <p class="dica m-0">
        Cópia {{ resultado.arquivo }} · {{ plural(resultado.dubladores, 'dublador', 'dubladores') }} ·
        {{ plural(resultado.entradas, 'obra a voltar', 'obras a voltar') }}<template v-if="resultado.descartadas"> · {{ resultado.descartadas }} que a obra não confirma mais (ficam de fora)</template>
        · {{ resultado.leituras }} leituras<template v-if="resultado.gravado"> · gravado<template v-if="resultado.falhas">, {{ resultado.falhas }} falhas</template></template>
      </p>
      <ul v-if="resultado.exemplos?.length" class="d-grid gap-sx lista-limpa dica">
        <li v-for="e in resultado.exemplos" :key="e.id">{{ e.nome }}: {{ plural(e.entradas, 'obra', 'obras') }}</li>
      </ul>
    </div>
    <div class="d-flex flex-wrap gap-sx">
      <button class="btn-secundario pequeno" type="button" :disabled="Boolean(ocupado)" @click="rodar(false)">{{ ocupado === 'Conferindo…' ? ocupado : 'Conferir' }}</button>
      <button class="btn-principal pequeno" type="button" :disabled="Boolean(ocupado) || !resultado?.dubladores" @click="rodar(true)">{{ ocupado === 'Restaurando…' ? ocupado : 'Restaurar' }}</button>
    </div>
  </section>
</template>
