<script setup>
import ModalBase from '@/components/ModalBase.vue'
import IconeApp from '@/components/IconeApp.vue'
import { temIcone } from '@/utils/icones'
import SeloPlano from '@/components/SeloPlano.vue'

/*
 * Folha de ações do botão "⋮" (Continuar assistindo, lista de dubladores...).
 *   <ModalAcoes :aberto="Boolean(item)" :titulo="item?.nome" :opcoes="opcoes" @escolher="..." @fechar="item = null" />
 * Opção: { id, rotulo, descricao?, icone?, perigo?, desativado?, href?, ativa?, selo?, separar? }
 *   ativa: o que a opção liga está ligado agora (série pausada, acompanhando…) — fica em destaque
 *   selo: um recurso de utils/planos.js — mostra o selo do plano que libera (a opção continua clicável)
 *   separar: uma linha antes da opção (começa um grupo, ex.: as ordens do plano pago)
 *   icone: nome de um ícone de utils/icones.js (ou um caractere, ex.: "✓")
 *   href: vira link externo (abre em nova aba)
 * Escolher uma opção emite "escolher" com o id e fecha o modal.
 */
defineProps({
  aberto: { type: Boolean, default: false },
  titulo: { type: String, default: '' },
  subtitulo: { type: String, default: '' },
  opcoes: { type: Array, default: () => [] },
  camada: { type: Number, default: 260 },
})
const emit = defineEmits(['escolher', 'fechar'])



function escolher(opcao) {
  if (opcao.desativado) return
  emit('escolher', opcao.id)
  emit('fechar')
}
</script>

<template>
  <ModalBase :aberto="aberto" :camada="camada" :rotulo="titulo || 'Opções'" @fechar="emit('fechar')">
    <p v-if="titulo" class="acoes-titulo">{{ titulo }}</p>
    <p v-if="subtitulo" class="acoes-sub">{{ subtitulo }}</p>
    <div class="acoes-lista">
      <component
        :is="o.href ? 'a' : 'button'"
        v-for="o in opcoes"
        :key="o.id"
        class="acao"
        :class="{ 'acao-perigo': o.perigo, 'acao-ativa': o.ativa, 'acao-separada': o.separar }"
        :aria-pressed="o.href ? undefined : (o.ativa ?? undefined)"
        :type="o.href ? undefined : 'button'"
        :href="o.href || undefined"
        :target="o.href ? '_blank' : undefined"
        :rel="o.href ? 'noopener' : undefined"
        :disabled="o.href ? undefined : o.desativado"
        @click="escolher(o)"
      >
        <span class="acao-icone" aria-hidden="true">
          <IconeApp v-if="temIcone(o.icone)" :nome="o.icone" />
          <template v-else>{{ o.icone }}</template>
        </span>
        <span class="acao-textos">{{ o.rotulo }}<small v-if="o.descricao">{{ o.descricao }}</small></span>
        <SeloPlano v-if="o.selo" :recurso="o.selo" :link="false" />
        <span v-if="o.ativa" class="acao-marca" aria-hidden="true">✓</span>
      </component>
    </div>
  </ModalBase>
</template>

<style scoped>
.acoes-titulo {
  margin: 4px 40px 4px 0;
  font-family: var(--display);
  font-size: 24px;
  font-weight: 700;
}
.acoes-sub {
  margin: 0 0 16px;
  color: var(--muted);
  font-size: 12px;
}
.acoes-lista {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 16px;
}
.acao {
  display: flex;
  align-items: center;
  gap: 16px;
  width: 100%;
  padding: 16px;
  border: 1px solid rgba(var(--cream-rgb), 0.08);
  border-radius: 16px;
  background: rgba(var(--cream-rgb), 0.03);
  color: var(--cream);
  font-family: var(--ui);
  font-size: 12px;
  font-weight: 600;
  text-align: left;
  text-decoration: none;
  cursor: pointer;
}
.acao:hover:not(:disabled) {
  border-color: rgba(var(--cream-rgb), 0.2);
}
.acao:disabled {
  opacity: 0.45;
  cursor: default;
}
.acao small {
  display: block;
  margin-top: 4px;
  color: var(--muted);
  font-size: 12px;
  font-weight: 400;
}
.acao-icone {
  display: grid;
  place-items: center;
  flex: 0 0 32px;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: rgba(var(--cream-rgb), 0.07);
  font-size: 12px;
}
.acao-icone svg {
  width: 15px;
  height: 15px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.9;
  stroke-linecap: round;
  stroke-linejoin: round;
}
/* ligada agora (série pausada, acompanhando…): verde-água, como os botões ligados do app */
.acao-ativa {
  border-color: rgba(var(--teal-rgb), 0.55);
  background: rgba(var(--teal-rgb), 0.1);
}
.acao-ativa .acao-icone { background: var(--teal); color: var(--sobre-teal); }
.acao-textos { flex: 1; min-width: 0; }
.acao-marca { flex: 0 0 auto; color: var(--teal); font-size: 16px; font-weight: 800; }
/* ação destrutiva: cor de perigo do design system ($straw, a mesma do .btn.danger) */
.acao-perigo {
  border-color: color-mix(in srgb, var(--color-straw) 45%, transparent);
  background: color-mix(in srgb, var(--color-straw) 8%, transparent);
  color: var(--color-straw);
}
.acao-perigo:hover:not(:disabled) {
  border-color: var(--color-straw);
  background: color-mix(in srgb, var(--color-straw) 14%, transparent);
}
.acao-perigo .acao-icone {
  background: color-mix(in srgb, var(--color-straw) 18%, transparent);
}
/* começo de um grupo (ex.: as ordens do plano pago): mais espaço antes, separando do grupo de cima */
.acao-separada { margin-top: 16px; }
</style>
