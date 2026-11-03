<script setup>
/*
 * As figuras dos temas do momento (utils/temas.js), desenhadas aqui mesmo em SVG (nada baixa da
 * rede): abóbora, morcego, teia, aranha, floco de neve, bola de Natal, gorro, estrela, claquete e
 * rolo de filme. Quem usa: components/tema/DecoracaoTema.vue e EnfeiteLogo.vue.
 *   <FiguraTema nome="abobora" />
 * Decoração: sempre aria-hidden (o leitor de tela não lê enfeite).
 */
defineProps({
  nome: { type: String, required: true },
})
</script>

<template>
  <svg v-if="nome === 'abobora'" class="figura" viewBox="0 0 64 64" aria-hidden="true">
    <path d="M30 14c0-5 2-8 6-10l2 3c-3 1-4 4-4 7z" fill="#4d7a2f" />
    <path d="M36 9c5-3 10-2 13 1-4 1-8 1-13-1z" fill="#6aa13f" />
    <ellipse cx="20" cy="38" rx="14" ry="20" fill="#e2701c" />
    <ellipse cx="44" cy="38" rx="14" ry="20" fill="#e2701c" />
    <ellipse cx="32" cy="38" rx="13" ry="22" fill="#f28a2a" />
    <path d="M24 31l5 6h-10zM40 31l5 6h-10z" fill="#3a1a05" />
    <path d="M18 44c4 6 24 6 28 0l-4 1-2 3-3-3-3 3-3-3-3 3-2-3z" fill="#3a1a05" />
    <path d="M25 34l2 2h-4zM41 34l2 2h-4z" fill="#ffc94d" opacity="0.8" />
  </svg>

  <svg v-else-if="nome === 'morcego'" class="figura" viewBox="0 0 64 32" aria-hidden="true">
    <path class="asa asa-esq" d="M32 14C26 6 14 4 2 10c5 1 8 4 9 8 3-3 7-3 9 0 2-2 5-2 7 1z" fill="#160d1f" />
    <path class="asa asa-dir" d="M32 14c6-8 18-10 30-4-5 1-8 4-9 8-3-3-7-3-9 0-2-2-5-2-7 1z" fill="#160d1f" />
    <ellipse cx="32" cy="16" rx="4" ry="6" fill="#1d1128" />
    <path d="M29 11l1-4 2 3 2-3 1 4z" fill="#1d1128" />
    <circle cx="30.5" cy="14" r="0.9" fill="#ffb347" />
    <circle cx="33.5" cy="14" r="0.9" fill="#ffb347" />
  </svg>

  <svg v-else-if="nome === 'teia'" class="figura" viewBox="0 0 200 200" fill="none" aria-hidden="true">
    <g stroke="currentColor" stroke-width="1.1" stroke-linecap="round">
      <path d="M0 0L200 70M0 0L170 170M0 0L70 200M0 0L200 0M0 0L0 200" />
      <path d="M40 0c2 10 4 14 14 19 0 10 0 14-6 22 4 8 6 10 4 18" />
      <path d="M80 0c2 14 6 22 24 33 0 16-2 24-14 36 6 12 6 18 2 32-8 6-10 8-16 22" />
      <path d="M124 0c4 18 10 28 34 44-2 22-8 34-24 50 6 18 4 26-6 44-12 8-16 14-24 30" />
      <path d="M0 40c10 2 14 4 19 14 10 0 14 0 22-6" />
      <path d="M0 80c14 2 22 6 33 24 16 0 24-2 36-14" />
      <path d="M0 124c18 4 28 10 44 34 22-2 34-8 50-24" />
    </g>
  </svg>

  <svg v-else-if="nome === 'aranha'" class="figura" viewBox="0 0 40 40" aria-hidden="true">
    <g stroke="#120a18" stroke-width="2" stroke-linecap="round" fill="none">
      <path d="M17 18l-8-6-4 2M17 21l-10-1-4 4M17 24l-8 5-2 5M23 18l8-6 4 2M23 21l10-1 4 4M23 24l8 5 2 5" />
    </g>
    <ellipse cx="20" cy="24" rx="6" ry="7" fill="#120a18" />
    <circle cx="20" cy="15" r="4" fill="#120a18" />
    <circle cx="18.5" cy="14.5" r="0.9" fill="#ff7a3d" />
    <circle cx="21.5" cy="14.5" r="0.9" fill="#ff7a3d" />
  </svg>

  <svg v-else-if="nome === 'floco'" class="figura" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <g stroke="currentColor" stroke-width="1.6" stroke-linecap="round">
      <path d="M12 2v20M3.3 7l17.4 10M3.3 17l17.4-10" />
      <path d="M9.5 3.5L12 6l2.5-2.5M9.5 20.5L12 18l2.5 2.5M4 10.5l3.3-.7-1-3.2M20 13.5l-3.3.7 1 3.2M4 13.5l3.3.7-1 3.2M20 10.5l-3.3-.7 1-3.2" />
    </g>
  </svg>

  <svg v-else-if="nome === 'bola'" class="figura" viewBox="0 0 40 48" aria-hidden="true">
    <path d="M20 0v6" stroke="#d9c9a0" stroke-width="1.2" />
    <rect x="15" y="5" width="10" height="6" rx="1.5" fill="#d4b25a" />
    <circle cx="20" cy="29" r="17" fill="currentColor" />
    <path d="M5 26c8 3 22 3 30 0M6 33c8 3 20 3 28 0" stroke="#fff" stroke-opacity="0.35" stroke-width="2" fill="none" />
    <ellipse cx="13" cy="22" rx="4" ry="6" fill="#fff" opacity="0.35" transform="rotate(30 13 22)" />
  </svg>

  <svg v-else-if="nome === 'gorro'" class="figura" viewBox="0 0 48 40" aria-hidden="true">
    <path d="M6 30C10 16 20 6 34 6c6 0 9 6 8 14-3-4-6-5-9-4 3 4 2 10-1 14z" fill="#d93a3a" />
    <path d="M30 6c4 0 8 2 10 6" stroke="#a82222" stroke-width="2" fill="none" />
    <rect x="3" y="28" width="34" height="9" rx="4.5" fill="#f4efe6" />
    <circle cx="42" cy="22" r="5" fill="#f4efe6" />
  </svg>

  <svg v-else-if="nome === 'estrela'" class="figura" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 1.8l3 6.4 7 .9-5.1 4.8 1.3 6.9L12 17.4l-6.2 3.4 1.3-6.9L2 9.1l7-.9z" fill="currentColor" />
    <path d="M12 5l1.8 3.9" stroke="#fff" stroke-opacity="0.55" stroke-width="1.2" stroke-linecap="round" />
  </svg>

  <svg v-else-if="nome === 'brilho'" class="figura" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 0c1 7 5 11 12 12-7 1-11 5-12 12-1-7-5-11-12-12 7-1 11-5 12-12z" fill="currentColor" />
  </svg>

  <svg v-else-if="nome === 'claquete'" class="figura" viewBox="0 0 48 40" aria-hidden="true">
    <rect x="3" y="14" width="42" height="24" rx="3" fill="#1b1712" stroke="currentColor" stroke-width="1.5" />
    <path d="M3 8l40-6 2 10-40 6z" fill="#1b1712" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" />
    <path d="M10 7l4 9M20 5.5l4 9M30 4l4 9" stroke="currentColor" stroke-width="3" />
    <path d="M9 24h30M9 30h18" stroke="currentColor" stroke-opacity="0.5" stroke-width="1.5" stroke-linecap="round" />
  </svg>

  <svg v-else-if="nome === 'rolo'" class="figura" viewBox="0 0 40 40" aria-hidden="true">
    <circle cx="20" cy="20" r="18" fill="currentColor" />
    <circle cx="20" cy="20" r="4" fill="#1b1712" />
    <circle cx="20" cy="9" r="4.5" fill="#1b1712" />
    <circle cx="20" cy="31" r="4.5" fill="#1b1712" />
    <circle cx="9" cy="20" r="4.5" fill="#1b1712" />
    <circle cx="31" cy="20" r="4.5" fill="#1b1712" />
  </svg>
</template>

<style scoped>
.figura { display: block; width: 100%; height: 100%; overflow: visible; }
</style>
