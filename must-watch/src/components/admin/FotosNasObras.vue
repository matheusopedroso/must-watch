<script setup>
/*
 * Admin → Base de dados → "Fotos nas obras": a foto do cadastro do app (complemento) vai para as
 * obras e para o índice dos dubladores — o mesmo passo 1d da rotina de domingo
 * (functions/fotosNasDublagens.js), na hora. Com a foto já na obra, "Dubladores desta obra" abre
 * com as fotos, sem esperar a leitura do cadastro de cada um.
 * "Conferir" só conta; "Atualizar" grava só as listas que mudam.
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
  ocupado.value = gravar ? 'Atualizando…' : 'Conferindo…'
  try {
    resultado.value = await chamarFuncaoFirebase('fotosNasDublagens', { gravar })
    if (gravar) ui.avisar(`${plural(resultado.value.obras || 0, 'obra atualizada', 'obras atualizadas')} ✓`)
  } catch (erro) {
    ui.avisar(erro?.message || 'Não deu para rodar agora.', { icone: 'aviso' })
  } finally {
    ocupado.value = ''
  }
}
</script>

<template>
  <section class="cartao d-grid gap-sx">
    <h2 class="m-0">Fotos nas obras</h2>
    <p class="texto m-0">
      Leva a foto do cadastro de cada dublador (a enviada ou a copiada da wiki) para as obras e para a lista de dubladores.
      Assim a página do título já abre com as fotos. A rotina de domingo faz o mesmo; aqui é para não esperar.
    </p>
    <p v-if="resultado" class="dica m-0">
      {{ plural(resultado.obras || 0, 'obra', 'obras') }} ({{ plural(resultado.listas || 0, 'lista', 'listas') }}) e
      {{ plural(resultado.indices || 0, 'dublador', 'dubladores') }} na lista
      {{ resultado.gravou ? 'atualizados' : 'a atualizar' }}<template v-if="resultado.falhas"> · {{ resultado.falhas }} falhas</template>
      · {{ resultado.leituras }} leituras
    </p>
    <div class="d-flex gap-sx flex-wrap">
      <button class="btn-secundario" type="button" :disabled="Boolean(ocupado)" @click="rodar(false)">{{ ocupado === 'Conferindo…' ? ocupado : 'Conferir' }}</button>
      <button class="btn-principal" type="button" :disabled="Boolean(ocupado)" :aria-busy="ocupado === 'Atualizando…'" @click="rodar(true)">{{ ocupado === 'Atualizando…' ? ocupado : 'Atualizar' }}</button>
    </div>
  </section>
</template>
