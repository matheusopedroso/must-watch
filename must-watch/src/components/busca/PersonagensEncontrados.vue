<script setup>
/*
 * Personagens na Busca ("quem dubla o Goku?"): o pôster da obra, o personagem e quem dubla.
 * Tocar abre o título já na aba Elenco, onde estão as vozes. Os itens vêm de
 * utils/personagens.js (personagensDaBusca): { chave, personagem, obra, vozes, atores }.
 */
import { useRouter } from 'vue-router'
import CartaoVoz from '@/components/CartaoVoz.vue'

defineProps({
  itens: { type: Array, required: true },
})
const router = useRouter()

const resumo = (p) => {
  const vozes = p.vozes.map((v) => v.nome)
  const quem = vozes.length > 2 ? `${vozes.slice(0, 2).join(', ')} e mais ${vozes.length - 2}` : vozes.join(' e ')
  return `${p.obra.titulo} · voz de ${quem}`
}
const abrir = (p) => router.push({ name: 'detalhes', params: { tipo: p.obra.tipo, id: p.obra.id }, query: { aba: 'elenco' } })
</script>

<template>
  <div class="personagens d-grid gap-sx">
    <CartaoVoz
      v-for="p in itens"
      :key="p.chave"
      formato="poster"
      :poster="p.obra.poster || ''"
      :nome="p.personagem"
      :detalhe="p.obra.ano || ''"
      :resumo="resumo(p)"
      :title="p.atores.length ? `${p.personagem} (${p.atores.join(', ')}) em ${p.obra.titulo}` : `${p.personagem} em ${p.obra.titulo}`"
      @click="abrir(p)"
    />
  </div>
</template>

<style scoped>
/* a mesma largura da grade de títulos; dois por linha no computador, um no celular */
.personagens { max-width: calc(var(--largura-conteudo) + 2 * var(--margem-lateral)); margin: 0 auto; padding: 0 var(--margem-lateral); grid-template-columns: repeat(2, minmax(0, 1fr)); }
@media (max-width: 760px) {
  .personagens { grid-template-columns: minmax(0, 1fr); }
}
</style>
