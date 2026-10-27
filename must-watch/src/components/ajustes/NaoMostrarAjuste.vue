<script setup>
/*
 * Perfil → Conteúdo → "Não me mostre": gêneros que a pessoa não quer ver e os títulos que
 * ela escondeu um a um (pelo "⋮ Mais" da página do título).
 *
 * O filtro é no aparelho — a lista já veio do TMDB e aqui só se tira o que ela não quer.
 * Esconder não é apagar: o título continua abrindo por link e aparecendo na busca; o que
 * ele deixa de fazer é aparecer sozinho nas grades, nas faixas e no sorteio.
 */
import { computed, ref } from 'vue'
import CartaoAjuste from '@/components/CartaoAjuste.vue'
import { CATALOGO_GENEROS, useConfigStore } from '@/stores/config'
import { alternarGenero, mostrarTitulo, nadaEscondido } from '@/utils/naoMostrar'

const config = useConfigStore()
const verTodos = ref(false)

const bloqueados = computed(() => config.naoMostrar?.generos || [])
const escondidos = computed(() => config.naoMostrar?.titulos || [])
const nada = computed(() => nadaEscondido(config.naoMostrar))

const selo = computed(() => {
  if (nada.value) return 'Nada escondido'
  const partes = []
  if (bloqueados.value.length) partes.push(`${bloqueados.value.length} ${bloqueados.value.length === 1 ? 'gênero' : 'gêneros'}`)
  if (escondidos.value.length) partes.push(`${escondidos.value.length} ${escondidos.value.length === 1 ? 'título' : 'títulos'}`)
  return partes.join(' · ')
})

/* a lista de títulos pode crescer muito: mostra os 6 últimos e abre o resto se pedirem */
const VISIVEIS = 6
const titulosAMostrar = computed(() => {
  const lista = [...escondidos.value].reverse()
  return verTodos.value ? lista : lista.slice(0, VISIVEIS)
})

const alternar = (id) => {
  config.naoMostrar = alternarGenero(config.naoMostrar, id, !bloqueados.value.includes(id))
}
const desfazer = (chave) => { config.naoMostrar = mostrarTitulo(config.naoMostrar, chave) }
</script>

<template>
  <CartaoAjuste
    titulo="Não me mostre"
    :selo="selo"
    :ligado="!nada"
    descricao="Gêneros e títulos que você não quer ver nas sugestões. Eles somem das grades, das faixas e do sorteio — mas continuam abrindo por link e pela busca."
  >
    <template #icone>
      <svg class="traco" viewBox="0 0 24 24"><path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6Z" /><circle cx="12" cy="12" r="2.5" /><path d="M4 20 20 4" /></svg>
    </template>

    <p class="rotulo-bloco">Gêneros</p>
    <div class="generos d-flex flex-wrap gap-sx" role="group" aria-label="Gêneros bloqueados">
      <button
        v-for="g in CATALOGO_GENEROS"
        :key="g.id"
        type="button"
        class="genero radius-pilula p-bl-sx p-i-default"
        :class="{ bloqueado: bloqueados.includes(g.id) }"
        :aria-pressed="bloqueados.includes(g.id)"
        @click="alternar(g.id)"
      >{{ g.nome }}</button>
    </div>

    <template v-if="escondidos.length">
      <p class="rotulo-bloco m-t-default">Títulos escondidos</p>
      <ul class="titulos d-grid gap-sx">
        <li v-for="t in titulosAMostrar" :key="t.chave" class="titulo-linha d-flex align-center gap-sx p-sx radius-sx">
          <span class="nome">{{ t.titulo }}</span>
          <button type="button" class="aj-link m-l-auto" @click="desfazer(t.chave)">Mostrar de novo</button>
        </li>
      </ul>
      <button
        v-if="escondidos.length > VISIVEIS"
        type="button"
        class="aj-link m-t-sx"
        @click="verTodos = !verTodos"
      >{{ verTodos ? 'Ver menos' : `Ver todos os ${escondidos.length}` }}</button>
    </template>
  </CartaoAjuste>
</template>

<style scoped>
.rotulo-bloco {
  margin: 0 0 8px;
  color: var(--muted);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.genero {
  border: 1px solid rgba(var(--cream-rgb), 0.12);
  background: rgba(var(--cream-rgb), 0.035);
  color: var(--muted);
  font-family: var(--ui);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.18s, color 0.18s, border-color 0.18s;
}
.genero:hover { color: var(--cream); background: rgba(var(--cream-rgb), 0.07); }
/* bloqueado fica riscado: diz "este não aparece" sem precisar de legenda */
.genero.bloqueado {
  border-color: rgba(var(--erro-rgb), 0.5);
  background: rgba(var(--erro-rgb), 0.1);
  color: var(--erro);
  text-decoration: line-through;
}
.titulos { list-style: none; margin: 0; padding: 0; }
.titulo-linha { border: 1px solid rgba(var(--cream-rgb), 0.1); background: rgba(var(--cream-rgb), 0.025); }
.nome { min-width: 0; font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style>
