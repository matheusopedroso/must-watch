<script setup>
/* Os ícones das seções do Perfil, num componente só: a tela e o menu do PC usam os mesmos. */
defineProps({
  nome: { type: String, required: true }, // ver `icone` em secoes.js
})
</script>

<template>
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <template v-if="nome === 'conta'">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 20c1.5-4 4.5-6 8-6s6.5 2 8 6" />
    </template>
    <template v-else-if="nome === 'conteudo'">
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m10 9 5 3-5 3V9Z" />
    </template>
    <template v-else-if="nome === 'aparencia'">
      <circle cx="12" cy="12" r="8" />
      <path d="M12 4a8 8 0 0 0 0 16" />
    </template>
    <template v-else-if="nome === 'avisos'">
      <path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4l2-2Z" />
      <path d="M10 20a2 2 0 0 0 4 0" />
    </template>
    <template v-else-if="nome === 'app'">
      <rect x="7" y="2" width="10" height="20" rx="2" />
      <path d="M11 18h2" />
    </template>
    <template v-else-if="nome === 'admin'">
      <path d="M12 3 4 6v6c0 4.5 3.4 8.2 8 9 4.6-.8 8-4.5 8-9V6l-8-3Z" />
    </template>
    <template v-else-if="nome === 'vozes'">
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    </template>
    <template v-else-if="nome === 'retrospectiva'">
      <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
    </template>
    <template v-else-if="nome === 'plano'">
      <path d="m12 3 2.6 5.6 6.4.8-4.7 4.3 1.2 6.3-5.5-3-5.5 3 1.2-6.3L3 9.4l6.4-.8L12 3Z" />
    </template>
    <template v-else-if="nome === 'sobre'">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 8h.01" />
    </template>
    <template v-else-if="nome === 'relatar'">
      <path d="M4 5h16v11H9l-5 4V5Z" />
      <path d="M12 8v4M12 14.5h.01" />
    </template>
    <template v-else-if="nome === 'sair'">
      <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" />
      <path d="M10 8 6 12l4 4M6 12h9" />
    </template>
  </svg>
</template>
