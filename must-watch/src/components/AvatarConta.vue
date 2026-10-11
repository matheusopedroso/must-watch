<script setup>
/* Foto do perfil (a escolhida, ou a do Google, ou a inicial; sem login, ícone de pessoa).
   Usado no menu do topo e na barra do celular. */
import { computed, ref, watch } from 'vue'
import { useContaStore } from '@/stores/conta'
import { useConfigStore } from '@/stores/config'
import { fotoDeExibicao } from '@/utils/perfil'

const conta = useContaStore()
const config = useConfigStore()
const fotoFalhou = ref(false)
// a foto escolhida em "Editar perfil" vence a do Google
const foto = computed(() => fotoDeExibicao(config.perfil, conta.usuario))
watch(foto, () => { fotoFalhou.value = false })
const inicial = computed(() => (config.perfil?.nome || conta.usuario?.nome || conta.usuario?.email || 'G').trim().charAt(0).toUpperCase())
</script>

<template>
  <span v-if="conta.conectadoGoogle && foto && !fotoFalhou" class="avatar">
    <img :src="foto" alt="" referrerpolicy="no-referrer" @error="fotoFalhou = true" />
  </span>
  <span v-else-if="conta.conectadoGoogle" class="avatar">{{ inicial }}</span>
  <svg v-else class="sem-conta" viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="8" r="3.5" />
    <path d="M5 20c.8-4 3.2-6 7-6s6.2 2 7 6" />
  </svg>
</template>

<style scoped>
.avatar {
  display: grid; place-items: center; width: 100%; height: 100%; overflow: hidden; border-radius: 50%;
  color: var(--gold); font-family: var(--display); font-size: 13px; font-weight: 800;
}
.avatar img { width: 100%; height: 100%; object-fit: cover; display: block; }
.sem-conta { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; }
</style>
