<script setup>
import { computed } from 'vue'
import { imagem } from '@/services/tmdb/imagens'
import { analisarProvedor } from '@/utils/provedores'

const props = defineProps({ provedores: { type: Object, default: null } })

/* Streaming / grátis / com anúncios; se não houver nenhum, mostra aluguel e compra */
const grupos = computed(() => {
  const p = props.provedores
  if (!p) return []
  const vistos = new Set()
  const unicos = (lista) =>
    lista
      .filter((x) => x.logo && !vistos.has(x.id) && vistos.add(x.id))
      .slice(0, 6)
      .map((x) => ({ ...x, ...analisarProvedor(x.nome) }))
  const principais = [
    { rotulo: 'Streaming', lista: unicos(p.assinatura) },
    { rotulo: 'Grátis', lista: unicos(p.gratis) },
    { rotulo: 'Grátis com anúncios', lista: unicos(p.anuncios) },
  ].filter((g) => g.lista.length)
  if (principais.length) return principais
  const alt = unicos([...p.aluguel, ...p.compra])
  return alt.length ? [{ rotulo: 'Alugar ou comprar', lista: alt }] : []
})
const temExtra = computed(() => grupos.value.some((g) => g.lista.some((x) => x.extra)))
</script>

<template>
  <div class="provedores m-b-default">
    <template v-if="grupos.length">
      <div v-for="g in grupos" :key="g.rotulo" class="linha">
        <span class="rotulo">{{ g.rotulo }}</span>
        <div class="logos">
          <span
            v-for="x in g.lista"
            :key="x.id"
            class="logo"
            :title="x.extra ? `${x.nome} — ${x.extra}` : x.nome"
          >
            <img :src="imagem(x.logo, 'p')" :alt="x.nome" loading="lazy" />
            <span v-if="x.extra" class="mais">+</span>
          </span>
        </div>
      </div>
      <p v-if="temExtra" class="nota">＋ pode exigir uma assinatura extra dentro do app</p>
    </template>
    <p v-else class="vazio">Não encontramos onde assistir por streaming no momento.</p>
  </div>
</template>

<style scoped>
.linha {
  display: flex;
  align-items: center;
  justify-content: flex-start;
gap: 8px;
  flex-wrap: wrap;
margin-bottom: 8px;
}
.rotulo {
font-size: 0.75rem;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--muted);
}
.logos {
  display: flex;
  /* muitos serviços: as logos descem de linha em vez de sair da caixa */
  flex-wrap: wrap;
  gap: 8px;
}
.logo {
  position: relative;
  line-height: 0;
}
.logo img {
  width: 30px;
  height: 30px;
border-radius: 8px;
  object-fit: cover;
  box-shadow: 0 3px 8px rgba(0, 0, 0, 0.4),
    0 0 0 1px rgba(var(--cream-rgb), 0.08);
}
.mais {
  position: absolute;
bottom: -4px;
right: -4px;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: var(--gold);
  color: var(--sobre-destaque);
font-size: 0.75rem;
  font-weight: 900;
  display: grid;
  place-items: center;
  line-height: 1;
  border: 1.5px solid var(--ink-2);
}
.nota,
.vazio {
font-size: 0.75rem;
  color: var(--muted);
  text-align: left;
margin: 4px 0 0;
}
</style>
