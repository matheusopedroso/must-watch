<script setup>
/*
 * O cartão da aba Dubladores do título (titulo/AbaDubladores.vue, 22/12/2026): o do Elenco ao contrário
 * (titulo/CartaoElencoRetrato.vue) — a foto em pé é a do DUBLADOR e, no canto, a fotinha do ator (até 3,
 * encavaladas, quando ele fez mais de um papel). A foto e o nome abrem a página do dublador; a linha de baixo diz
 * quem ele dubla ("voz de Tony Stark") e, com 2+ personagens, abre a lista deles.
 *   grupo: utils/elencoPorDublador.js → { chave, dublador: { id, local, nome, foto }, personagens: [{ atorId, ator, foto, personagem }] }
 *   foto: a foto final do dublador (a do cadastro vence a do TMDB: stores/pessoas.js → fotoFinal)
 */
import { computed } from 'vue'
import AvatarVoz from '@/components/AvatarVoz.vue'
import FotoPessoa from '@/components/FotoPessoa.vue'
import { imagem } from '@/services/tmdb/imagens'
import { fotoOk, aoFalharFoto } from '@/utils/fotosQuebradas'
import { textoDosPersonagens } from '@/utils/elencoPorDublador'
import { plural } from '@/utils/numeros'

const props = defineProps({
  grupo: { type: Object, required: true },
  foto: { type: String, default: null },
  estudio: { type: String, default: '' }, // o estúdio dele na obra (embaixo do papel), quando a obra tem mais de um
})
const emit = defineEmits(['abrir', 'personagens'])

const nome = computed(() => props.grupo.dublador.nome)
const papeis = computed(() => props.grupo.personagens)
// as fotinhas: os atores (sem repetir; o "só o personagem" não tem ator e fica de fora)
const atores = computed(() => papeis.value.filter((p, i, todos) => p.ator && todos.findIndex((x) => (x.atorId || x.ator) === (p.atorId || p.ator)) === i).slice(0, 3))
const legenda = computed(() => (papeis.value.length > 1 ? textoDosPersonagens(papeis.value) : `voz de ${papeis.value[0]?.personagem || papeis.value[0]?.ator || '—'}`))
</script>

<template>
  <div class="cartao-dublador d-grid gap-sx">
    <div class="foto-area position-relative">
      <button class="foto radius-default p-0" type="button" :aria-label="`${nome}, ${legenda}`" @click="emit('abrir', grupo)">
        <!-- as iniciais ficam embaixo e a foto entra por cima quando chega: o quadro nunca fica vazio -->
        <AvatarVoz :nome="nome" />
        <img v-if="fotoOk(foto)" v-surgir referrerpolicy="no-referrer" class="sobre-iniciais" :src="imagem(foto, 'c')" alt="" loading="lazy" @error="aoFalharFoto($event, foto)" />
      </button>
      <!-- a fotinha redonda do ator original (até 3, encavaladas) -->
      <span v-if="atores.length" class="fotinhas d-flex" :title="atores.map((p) => p.ator).join(', ')">
        <FotoPessoa v-for="p in atores" :key="p.atorId || p.ator" class="fotinha" :foto="p.foto" :alt="p.ator" :pessoa-id="p.atorId" :tamanho="32" />
      </span>
    </div>

    <button class="nome p-0" type="button" tabindex="-1" aria-hidden="true" @click="emit('abrir', grupo)">{{ nome }}</button>
    <button v-if="papeis.length > 1" class="papeis d-flex align-center gap-sx p-0" type="button" :aria-label="`Ver os ${plural(papeis.length, 'personagem', 'personagens')} de ${nome}`" @click="emit('personagens', grupo)">
      <span class="papeis-texto">{{ legenda }}</span><span aria-hidden="true">›</span>
    </button>
    <small v-else class="personagem txt-color-muted">{{ legenda }}</small>
    <small v-if="estudio" class="personagem txt-color-muted">{{ estudio }}</small>
  </div>
</template>

<style scoped>
.cartao-dublador { align-content: start; min-width: 0; grid-template-columns: minmax(0, 1fr); }
.cartao-dublador button { border: 0; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
/* a foto: o mesmo quadro do cartão do Elenco (titulo/CartaoElencoRetrato.vue) */
.foto {
  position: relative;
  display: grid;
  width: 100%;
  aspect-ratio: 3 / 4;
  overflow: hidden;
  border: 1px solid rgba(var(--cream-rgb), 0.12) !important;
  background: var(--ink-2) !important;
  box-shadow: 0 12px 28px rgba(0, 0, 0, 0.45);
  transition: border-color 0.2s, transform 0.2s;
}
.foto img { position: absolute; inset: 0; display: block; width: 100%; height: 100%; object-fit: cover; object-position: center 20%; }
.foto:hover, .foto:focus-visible { border-color: rgba(var(--gold-rgb), 0.5) !important; transform: translateY(-2px); }
.cartao-dublador .nome { font-size: 0.875rem; font-weight: 700; line-height: 1.3; color: var(--cream); overflow-wrap: anywhere; }
.personagem { font-size: 0.75rem; line-height: 1.3; }
.fotinhas { position: absolute; right: 8px; bottom: 8px; z-index: 1; pointer-events: none; }
.fotinha { border: 2px solid var(--ink); box-shadow: 0 4px 12px rgba(0, 0, 0, 0.5); }
.fotinha + .fotinha { margin-left: -8px; }
/* "Goku, Gohan e mais 2 ›": tem cara de link, abre a lista dos personagens */
.papeis { justify-self: start; max-width: 100%; color: var(--gold) !important; font-size: 0.75rem !important; font-weight: 700; }
.papeis-texto { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-decoration: underline; text-underline-offset: 4px; text-decoration-color: rgba(var(--gold-rgb), 0.5); }
.papeis:hover .papeis-texto, .papeis:focus-visible .papeis-texto { color: var(--cream); text-decoration-color: currentColor; }
@media (prefers-reduced-motion: reduce) {
  .foto { transition: none; }
}
</style>
