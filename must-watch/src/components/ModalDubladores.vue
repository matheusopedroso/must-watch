<script setup>
import ModalBase from '@/components/ModalBase.vue'
import { imagem } from '@/services/tmdb'
import { rotuloTemporadas } from '@/utils/temporadas'

defineProps({
  aberto: { type: Boolean, default: false },
  ator: { type: Object, default: null },
  titulo: { type: String, default: '' },
  lista: { type: Array, default: () => [] },
})
const emit = defineEmits(['abrir', 'fechar'])
</script>

<template>
  <ModalBase :aberto="aberto" :camada="255" rotulo="Dubladores" @fechar="emit('fechar')">
    <h2 class="titulo-modal">Dubladores</h2>
    <p class="descricao">
      Vozes de <b>{{ ator?.nome }}</b>
      <template v-if="ator?.personagem"> como {{ ator.personagem }}</template>
      <template v-if="titulo"> em <i>{{ titulo }}</i></template>
    </p>

    <div class="lista">
      <component
        :is="d.id ? 'button' : 'div'"
        v-for="d in lista"
        :key="d.id || d.nome"
        class="item"
        :class="{ clicavel: d.id }"
        :type="d.id ? 'button' : undefined"
        @click="d.id && emit('abrir', d)"
      >
        <img v-if="d.foto" :src="imagem(d.foto, 'm')" alt="" />
        <div v-else class="sem-foto">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>
        </div>
        <div class="info">
          <span class="nome">{{ d.nome }}</span>
          <span v-if="d.estudio || d.temporadas?.length" class="estudio">
            {{ [rotuloTemporadas(d.temporadas), d.estudio].filter(Boolean).join(' · ') }}
          </span>
        </div>
        <svg v-if="d.id" class="seta" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>
      </component>
    </div>
  </ModalBase>
</template>

<style scoped>
.titulo-modal { font-family: var(--display); font-weight: 700; font-size: 24px; margin: 8px 0; text-align: center; }
.descricao { font-size: 12px; color: var(--muted); text-align: center; line-height: 1.6; margin: 0 0 16px; }
.descricao b { color: var(--cream); }
.lista { display: grid; gap: 8px; }
.item {
  display: flex; align-items: center; gap: 12px; width: 100%; padding: 10px; border-radius: 14px;
  font: inherit; color: inherit; text-align: left;
  background: rgba(244, 237, 224, 0.03); border: 1px solid rgba(244, 237, 224, 0.08);
}
.clicavel { cursor: pointer; }
.clicavel:hover { border-color: rgba(232, 184, 75, 0.46); background: rgba(232, 184, 75, 0.07); }
img, .sem-foto {
  width: 44px; height: 44px; border-radius: 50%; object-fit: cover; flex: 0 0 auto;
  background: var(--ink-2); display: grid; place-items: center;
}
.info { flex: 1; min-width: 0; }
.nome { display: block; font-family: var(--ui); font-size: 13px; font-weight: 700; }
.estudio { display: block; margin-top: 3px; color: var(--muted); font-family: var(--ui); font-size: 11px; }
svg { width: 18px; height: 18px; fill: none; stroke: var(--muted); stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.seta { width: 16px; height: 16px; flex: 0 0 auto; }
</style>
