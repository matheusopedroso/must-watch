<script setup>
/*
 * Uma lista de pessoas na Busca (dubladores, atores ou diretores): foto (ou emoji), nome e
 * uma linha de detalhe; tocar abre a página. Os cartões vêm prontos de utils/busca.js:
 *   { chave, foto, emoji, nome, detalhe, destino }   (destino: rota do vue-router ou null)
 */
import { useRouter } from 'vue-router'
import { imagem } from '@/services/tmdb/imagens'

defineProps({
  itens: { type: Array, required: true },
})

const router = useRouter()
const abrir = (item) => { if (item.destino) router.push(item.destino) }
</script>

<template>
  <div class="entidades-lista">
    <button v-for="item in itens" :key="item.chave" class="entidade" type="button" @click="abrir(item)">
      <span class="entidade-foto">
        <img v-if="item.foto" loading="lazy" :src="imagem(item.foto, 'p')" alt="" />
        <span v-else>{{ item.emoji }}</span>
      </span>
      <span class="entidade-texto">
        <strong>{{ item.nome }}</strong>
        <small>{{ item.detalhe }}</small>
      </span>
    </button>
  </div>
</template>

<style scoped>
.entidades-lista {
  max-width: 820px;
  margin: 0 auto;
  padding: 0 16px;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
  gap: 8px;
}
.entidade {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 8px;
  border: 1px solid rgba(244, 237, 224, 0.1);
  border-radius: 14px;
  background: rgba(244, 237, 224, 0.035);
  color: var(--cream);
  text-align: left;
  cursor: pointer;
}
.entidade:hover {
  border-color: rgba(var(--gold-rgb), 0.55);
  background: rgba(var(--gold-rgb), 0.08);
}
.entidade-foto {
  width: 42px;
  height: 42px;
  border-radius: 50%;
  overflow: hidden;
  flex: 0 0 auto;
  display: grid;
  place-items: center;
  background: var(--ink-2);
  font-size: 18px;
}
.entidade-foto img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.entidade-texto {
  min-width: 0;
  display: grid;
  gap: 4px;
}
.entidade-texto strong {
  font-size: 13px;
  font-weight: 600;
  line-height: 1.2;
}
.entidade-texto small {
  font-size: 9px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--muted);
}
@media (max-width: 560px) {
  .entidades-lista { grid-template-columns: 1fr; }
}
</style>
