<script setup>
/*
 * Organizar a Início (Ajustes → Conteúdo → Seções da Início): subir/descer cada seção e
 * ligar/desligar. Vale na hora (config.home, vai com a conta). "Sugestões" é fixa: só muda de lugar.
 * Setas em vez de arrastar: no celular, arrastar dentro de uma lista que rola é fácil de errar.
 */
import { computed } from 'vue'
import ModalBase from './ModalBase.vue'
import Interruptor from './Interruptor.vue'
import { useConfigStore } from '@/stores/config'
import { HOME_PADRAO, alternarSecao, ehPadrao, moverSecao, secoesOrdenadas } from '@/utils/secoesInicio'

defineProps({ aberto: { type: Boolean, default: false } })
const emit = defineEmits(['fechar'])
const config = useConfigStore()

const secoes = computed(() => secoesOrdenadas(config.home))
const padrao = computed(() => ehPadrao(config.home))

const mover = (id, passo) => { config.home = moverSecao(config.home, id, passo) }
const alternar = (id, ligada) => { config.home = alternarSecao(config.home, id, ligada) }
const restaurar = () => { config.home = JSON.parse(JSON.stringify(HOME_PADRAO)) }
</script>

<template>
  <ModalBase :aberto="aberto" rotulo="Seções da Início" @fechar="emit('fechar')">
    <h2 class="titulo">Seções da Início</h2>
    <p class="desc">Escolha a ordem e o que aparece. Seção desligada não carrega nada.</p>

    <ol class="lista d-grid gap-sx">
      <li
        v-for="(s, i) in secoes"
        :key="s.id"
        class="secao d-flex align-center gap-default p-default radius-default"
        :class="{ desligada: !s.ligada }"
      >
        <span class="setas d-grid gap-sx">
          <button
            type="button"
            class="seta d-grid grid-center radius-full"
            :aria-label="`Subir ${s.rotulo}`"
            :disabled="i === 0"
            @click="mover(s.id, -1)"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 15 6-6 6 6" /></svg>
          </button>
          <button
            type="button"
            class="seta d-grid grid-center radius-full"
            :aria-label="`Descer ${s.rotulo}`"
            :disabled="i === secoes.length - 1"
            @click="mover(s.id, 1)"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
          </button>
        </span>
        <span class="textos d-grid">
          <strong>{{ s.rotulo }}</strong>
          <small>{{ s.descricao }}</small>
        </span>
        <span v-if="s.fixa" class="fixa">Sempre</span>
        <Interruptor v-else :model-value="s.ligada" :rotulo="`Mostrar ${s.rotulo}`" @update:model-value="alternar(s.id, $event)" />
      </li>
    </ol>

    <div class="rodape d-flex align-center justify-between gap-default">
      <button type="button" class="restaurar" :disabled="padrao" @click="restaurar">Restaurar padrão</button>
      <button type="button" class="btn primary radius-md medium" @click="emit('fechar')">Pronto</button>
    </div>
  </ModalBase>
</template>

<style scoped>
.titulo { margin: 8px 0; font-family: var(--display); font-size: 24px; text-align: center; }
.desc { margin: 0 auto 16px; max-width: 38ch; color: var(--muted); font-size: 12px; line-height: 1.55; text-align: center; }
.lista { margin: 0; padding: 0; list-style: none; }
.secao {
  border: 1px solid rgba(244, 237, 224, 0.08);
  background: rgba(244, 237, 224, 0.035);
  transition: opacity 0.15s;
}
.secao.desligada .textos { opacity: 0.5; }
.setas { flex: 0 0 auto; }
.seta {
  width: 24px;
  height: 24px;
  padding: 0;
  border: 1px solid rgba(244, 237, 224, 0.14);
  background: none;
  color: var(--cream);
  cursor: pointer;
}
.seta:hover:not(:disabled) { border-color: rgba(var(--gold-rgb), 0.6); color: var(--gold); }
.seta:disabled { opacity: 0.25; cursor: default; }
.seta svg { width: 14px; height: 14px; fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
.textos { flex: 1; min-width: 0; gap: 4px; }
.textos strong { color: var(--cream); font-family: var(--ui); font-size: 13px; font-weight: 700; }
.textos small { color: var(--muted); font-size: 11px; line-height: 1.4; }
.fixa {
  flex: 0 0 auto;
  padding: 4px 8px;
  border-radius: 999px;
  background: rgba(244, 237, 224, 0.06);
  color: var(--muted);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.rodape { margin-top: 24px; }
.restaurar {
  padding: 8px 0;
  border: 0;
  background: none;
  color: var(--muted);
  font-family: var(--ui);
  font-size: 12px;
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;
}
.restaurar:hover:not(:disabled) { color: var(--cream); }
.restaurar:disabled { opacity: 0.4; cursor: default; text-decoration: none; }
</style>
