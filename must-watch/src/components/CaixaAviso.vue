<script setup>
/*
 * A caixa de aviso do app (o "alert"): um recado dentro da tela — atenção antes de gravar, um erro
 * que pede ação, uma informação. Fundo e borda na cor do tipo, o ícone à esquerda, título opcional.
 *   <CaixaAviso tipo="atencao" titulo="Perto do limite">O documento da obra fica com ~720 KB de 1 MB.</CaixaAviso>
 *   tipo: info (padrão) · atencao · erro · sucesso
 * O aviso que some sozinho é o toast (AvisoToast.vue, ui.avisar); este fica na tela.
 * erro e atencao são anunciados pelo leitor de tela (role="alert" / "status").
 */
import IconeApp from '@/components/IconeApp.vue'
import { computed } from 'vue'

const props = defineProps({
  tipo: { type: String, default: 'info', validator: (t) => ['info', 'atencao', 'erro', 'sucesso'].includes(t) },
  titulo: { type: String, default: '' },
})
const ICONES = { info: 'info', atencao: 'atencao', erro: 'erro', sucesso: 'visto-circulo' }
const papel = computed(() => (props.tipo === 'erro' ? 'alert' : 'status'))
</script>

<template>
  <div class="caixa-aviso d-flex gap-sx p-sx radius-default" :class="`caixa-${tipo}`" :role="papel">
    <IconeApp :nome="ICONES[tipo]" class="caixa-icone icon-md" />
    <div class="caixa-texto d-grid">
      <strong v-if="titulo" class="caixa-titulo">{{ titulo }}</strong>
      <div class="caixa-corpo"><slot /></div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.caixa-aviso {
  --cor-rgb: var(--cream-rgb);
  align-items: flex-start;
  border: 1px solid rgba(var(--cor-rgb), 0.35);
  background: rgba(var(--cor-rgb), 0.08);
  color: var(--cream);
}
// as cores fixas dos avisos (base/_variaveis.scss): não mudam com a cor do tema
.caixa-info { --cor-rgb: var(--alerta-info-rgb); }
.caixa-atencao { --cor-rgb: var(--alerta-atencao-rgb); }
.caixa-erro { --cor-rgb: var(--alerta-erro-rgb); }
.caixa-sucesso { --cor-rgb: var(--alerta-sucesso-rgb); }

.caixa-icone { flex: 0 0 auto; color: rgb(var(--cor-rgb)); }
.caixa-texto { gap: 4px; min-width: 0; }
.caixa-titulo { color: rgb(var(--cor-rgb)); font-size: 0.8125rem; line-height: 20px; }
.caixa-corpo { color: rgba(var(--cream-rgb), 0.86); font-size: 0.75rem; line-height: 1.55; }
// sem título, o texto alinha com o meio do ícone (20px)
.caixa-texto:not(:has(.caixa-titulo)) .caixa-corpo { padding-top: 1px; }
</style>
