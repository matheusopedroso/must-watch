<script setup>
/*
 * Personagens na Busca ("quem dubla o Goku?"): uma faixa como a das pessoas logo abaixo — o pôster da
 * obra (pessoa/RetratoVoz.vue), o personagem e, embaixo, a obra e quem dubla.
 * Tocar abre a página do personagem (views/PersonagemView.vue): as vozes, o ator original e as outras obras. Os itens vêm de
 * utils/personagens.js (personagensDaBusca): { chave, personagem, obra, vozes, atores }.
 */
import { useRouter } from 'vue-router'
import { rotaPersonagem } from '@/utils/personagensDaObra'
import RetratoVoz from '@/components/pessoa/RetratoVoz.vue'
import TrilhoComSetas from '@/components/TrilhoComSetas.vue'

defineProps({
  itens: { type: Array, required: true },
})
const router = useRouter()

const resumo = (p) => {
  const vozes = p.vozes.map((v) => v.nome)
  const quem = vozes.length > 2 ? `${vozes.slice(0, 2).join(', ')} e mais ${vozes.length - 2}` : vozes.join(' e ')
  return `${p.obra.titulo} · voz de ${quem}`
}
const abrir = (p) => router.push(rotaPersonagem(p.obra, p.personagem)
  || { name: 'detalhes', params: { tipo: p.obra.tipo, id: p.obra.id }, query: { aba: 'elenco' } })
</script>

<template>
  <div class="personagens">
    <TrilhoComSetas largura="148px" largura-movel="120px" espaco="16px" espaco-movel="8px" rotulo="Personagens">
      <RetratoVoz
        v-for="p in itens"
        :key="p.chave"
        formato="poster"
        :foto="p.obra.poster || ''"
        :nome="p.personagem"
        :selo="p.obra.ano ? String(p.obra.ano) : ''"
        :resumo="resumo(p)"
        :title="p.atores.length ? `${p.personagem} (${p.atores.join(', ')}) em ${p.obra.titulo}` : `${p.personagem} em ${p.obra.titulo}`"
        @click="abrir(p)"
      />
    </TrilhoComSetas>
  </div>
</template>

<style scoped>
/* a mesma largura das outras faixas e grades da Busca */
.personagens { max-width: calc(var(--largura-conteudo) + 2 * var(--margem-lateral)); margin: 0 auto; padding: 0 var(--margem-lateral); }
</style>
