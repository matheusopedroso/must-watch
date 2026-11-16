<script setup>
/*
 * Aba "Por dublador" do Elenco → "4 personagens": quem essa voz fez no título — o personagem, o
 * ator original e a foto dele (o mesmo visual do modal "Dubladores", ModalDubladores.vue).
 * Tocar num personagem abre o ator; "Ver dublador" abre a página da voz. Nenhuma leitura: os
 * dados vêm do elenco e da dublagem já carregados (utils/elencoPorDublador.js).
 */
import ModalBase from '@/components/ModalBase.vue'
import FotoPessoa from '@/components/FotoPessoa.vue'

defineProps({
  aberto: { type: Boolean, default: false },
  grupo: { type: Object, default: null }, // { dublador, personagens: [{ atorId, ator, foto, imagem, personagem, observacao }] }
  titulo: { type: String, default: '' },  // a obra
})
const emit = defineEmits(['fechar', 'abrir-ator', 'abrir-dublador'])
</script>

<template>
  <ModalBase :aberto="aberto" :camada="255" rotulo="Personagens" @fechar="emit('fechar')">
    <template v-if="grupo">
      <h2 class="titulo-modal">Personagens</h2>
      <p class="descricao-modal">
        Quem <b>{{ grupo.dublador.nome }}</b> dublou<template v-if="titulo"> em <i>{{ titulo }}</i></template>
      </p>
      <div class="lista">
        <button
          v-for="(p, i) in grupo.personagens"
          :key="`${p.atorId}-${i}`"
          class="item"
          :class="{ clicavel: p.atorId }"
          type="button"
          :disabled="!p.atorId"
          @click="emit('abrir-ator', p)"
        >
          <!-- a foto do personagem (da wiki), quando há; senão, a do ator original -->
          <FotoPessoa sem-cadastro :foto="p.imagem || p.foto" :alt="p.personagem || p.ator" :tamanho="44" />
          <span class="info">
            <span class="nome">{{ p.personagem || p.ator }}</span>
            <span v-if="p.personagem && p.ator" class="ator">{{ p.ator }}</span>
            <span v-if="p.observacao" class="observacao">{{ p.observacao }}</span>
          </span>
        </button>
      </div>
      <div class="modal-acoes">
        <button class="btn-secundario" type="button" @click="emit('abrir-dublador')">Ver {{ grupo.dublador.nome }}</button>
        <button class="btn-principal" type="button" @click="emit('fechar')">Fechar</button>
      </div>
    </template>
  </ModalBase>
</template>

<style scoped>
.titulo-modal { margin: 8px 0 4px; font-family: var(--display); font-size: 1.375rem; text-align: center; }
.descricao-modal { margin: 0 0 16px; color: var(--muted); font-size: 0.75rem; text-align: center; }
.lista { display: grid; gap: 8px; max-height: 60vh; overflow-y: auto; }
.item {
  display: flex; align-items: center; gap: 16px; width: 100%; padding: 8px; border-radius: var(--raio);
  font: inherit; color: inherit; text-align: left;
  background: rgba(var(--cream-rgb), 0.03); border: 1px solid rgba(var(--cream-rgb), 0.08);
}
.item:disabled { cursor: default; opacity: 1; }
.clicavel { cursor: pointer; }
.clicavel:hover, .clicavel:focus-visible { border-color: rgba(var(--gold-rgb), 0.46); background: rgba(var(--gold-rgb), 0.07); outline: none; }
.info { flex: 1; min-width: 0; }
.nome { display: block; font-family: var(--ui); font-size: 0.8125rem; font-weight: 700; }
.ator { display: block; margin-top: 4px; color: var(--muted); font-family: var(--ui); font-size: 0.6875rem; }
.observacao { display: block; margin-top: 4px; color: var(--gold); font-family: var(--ui); font-size: 0.6875rem; font-style: italic; }
.modal-acoes { display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; }
</style>
