<script setup>
/*
 * Admin → Base de dados → "Restaurar fotos dos atores": as entradas do índice dos dubladores que
 * estão sem a foto do ator (as refeitas pelo "Restaurar índice" voltaram sem ela) ganham a foto
 * que o mesmo ator tem em outro dublador ou, sem ela, a do TMDB — functions/restaurarIndice.js.
 * "Conferir" só conta (lê dubladores/ uma vez); "Restaurar" consulta o TMDB (até 4000 atores por vez)
 * e grava só a foto. Quem o TMDB não tem foto não volta para a fila nas rodadas seguintes.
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
  ocupado.value = gravar ? 'Restaurando…' : 'Conferindo…'
  try {
    resultado.value = await chamarFuncaoFirebase('restaurarFotosAtores', { gravar })
    if (gravar) ui.avisar(`${plural(resultado.value.comFoto || 0, 'foto voltou', 'fotos voltaram')} ✓`)
  } catch (erro) {
    ui.avisar(erro?.message || 'Não deu para rodar agora.', { icone: 'aviso' })
  } finally {
    ocupado.value = ''
  }
}
</script>

<template>
  <section class="cartao d-grid gap-sx">
    <h2 class="m-0">Restaurar fotos dos atores</h2>
    <p class="texto m-0">
      Devolve a foto do ator às obras da página dos dubladores que ficaram sem ela ("Quem mais dublou" sem rosto).
      Usa a foto que o ator já tem em outro dublador e, sem ela, a do TMDB. Só a foto é gravada.
    </p>
    <div v-if="resultado" class="d-grid gap-sx">
      <p class="dica m-0">
        {{ plural(resultado.entradas, 'obra sem foto', 'obras sem foto') }} · {{ plural(resultado.atores, 'ator', 'atores') }}
        ({{ resultado.doIndice }} pelo índice, {{ resultado.paraTmdb }} pelo TMDB<template v-if="resultado.semFotoNoTmdbAntes">, {{ resultado.semFotoNoTmdbAntes }} já vistos sem foto no TMDB</template>)
        · {{ resultado.leituras }} leituras
      </p>
      <p v-if="resultado.gravado" class="dica m-0">
        Gravado: {{ plural(resultado.comFoto, 'obra', 'obras') }} em {{ plural(resultado.dubladores, 'dublador', 'dubladores') }}
        <template v-if="resultado.semFotoNoTmdb"> · {{ resultado.semFotoNoTmdb }} sem foto no TMDB</template>
        <template v-if="resultado.falhasTmdb"> · {{ resultado.falhasTmdb }} falhas no TMDB</template>
        <template v-if="resultado.falhas"> · {{ resultado.falhas }} falhas ao gravar</template>
        <template v-if="resultado.restamTmdb"> · faltam {{ resultado.restamTmdb }} atores: rode de novo</template>
      </p>
    </div>
    <div class="d-flex flex-wrap gap-sx">
      <button class="btn-secundario pequeno" type="button" :disabled="Boolean(ocupado)" @click="rodar(false)">{{ ocupado === 'Conferindo…' ? ocupado : 'Conferir' }}</button>
      <button class="btn-principal pequeno" type="button" :disabled="Boolean(ocupado) || !resultado?.entradas" @click="rodar(true)">{{ ocupado === 'Restaurando…' ? ocupado : 'Restaurar' }}</button>
    </div>
  </section>
</template>
