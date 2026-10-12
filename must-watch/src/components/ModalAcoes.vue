<script setup>
import ModalBase from '@/components/ModalBase.vue'

/*
 * Folha de ações do botão "⋮" (Continuar assistindo, lista de dubladores...).
 *   <ModalAcoes :aberto="Boolean(item)" :titulo="item?.nome" :opcoes="opcoes" @escolher="..." @fechar="item = null" />
 * Opção: { id, rotulo, descricao?, icone?, perigo?, desativado?, href?, ativa? }
 *   ativa: o que a opção liga está ligado agora (série pausada, acompanhando…) — fica em destaque
 *   icone: nome do ícone abaixo (ou um caractere, ex.: "✓")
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

const ICONES = {
  excluir: ['M4 7h16', 'M10 11v6', 'M14 11v6', 'M6 7l1 13h10l1-13', 'M9 7V4h6v3'],
  sincronizar: ['M3 12a9 9 0 0 1 15-6.7L21 8', 'M21 3v5h-5', 'M21 12a9 9 0 0 1-15 6.7L3 16', 'M3 21v-5h5'],
  editar: ['M4 20h4L19 9l-4-4L4 16v4Z', 'm13.5 6.5 4 4'],
  importar: ['M12 4v11', 'M7 10l5 5 5-5', 'M5 20h14'],
  estudio: ['M4 20h16', 'M6 20V10l6-5 6 5v10', 'M10 20v-5h4v5'],
  externo: ['M14 4h6v6', 'M20 4 11 13', 'M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5'],
  texto: ['M5 6h14', 'M5 10h14', 'M5 14h9', 'm15 18 2-4 2 4', 'M15.6 17h2.8'],
  visto: ['m5 12.5 4.5 4.5L19 7.5'],
  pausar: ['M9 5v14', 'M15 5v14'],
  retomar: ['M8 5v14l11-7Z'],
  sino: ['M6 16v-5a6 6 0 0 1 12 0v5l2 2H4l2-2Z', 'M10 20a2 2 0 0 0 4 0'],
  assistir: ['M8 5v14l11-7Z'],
  remover: ['M6 6l12 12', 'M18 6 6 18'],
  desativar: ['M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18Z', 'm5.6 5.6 12.8 12.8'],
  imagem: ['M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z', 'm3 16 5-5 4 4 3-3 6 6', 'M8.5 7.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3Z'],
  ocultar: ['M3 3l18 18', 'M10.6 5.1A10.7 10.7 0 0 1 12 5c6.4 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4', 'M6.6 6.6C3.9 8.4 2 12 2 12s3.6 7 10 7c1.8 0 3.4-.5 4.8-1.3', 'M9.9 9.9a3 3 0 0 0 4.2 4.2'],
  wiki: ['M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5Z', 'M4 19a2 2 0 0 1 2-2h13', 'M9 7h6', 'M9 11h4'],
  'nao-dublador': ['M10 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8Z', 'M3 21a7 7 0 0 1 11-5.7', 'm16 16 5 5', 'm21 16-5 5'],
}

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
        :class="{ 'acao-perigo': o.perigo, 'acao-ativa': o.ativa }"
        :aria-pressed="o.href ? undefined : (o.ativa ?? undefined)"
        :type="o.href ? undefined : 'button'"
        :href="o.href || undefined"
        :target="o.href ? '_blank' : undefined"
        :rel="o.href ? 'noopener' : undefined"
        :disabled="o.href ? undefined : o.desativado"
        @click="escolher(o)"
      >
        <span class="acao-icone" aria-hidden="true">
          <svg v-if="ICONES[o.icone]" viewBox="0 0 24 24"><path v-for="d in ICONES[o.icone]" :key="d" :d="d" /></svg>
          <template v-else>{{ o.icone }}</template>
        </span>
        <span class="acao-textos">{{ o.rotulo }}<small v-if="o.descricao">{{ o.descricao }}</small></span>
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
  border: 1px solid rgba(244, 237, 224, 0.08);
  border-radius: 16px;
  background: rgba(244, 237, 224, 0.03);
  color: var(--cream);
  font-family: var(--ui);
  font-size: 12px;
  font-weight: 600;
  text-align: left;
  text-decoration: none;
  cursor: pointer;
}
.acao:hover:not(:disabled) {
  border-color: rgba(244, 237, 224, 0.2);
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
  background: rgba(244, 237, 224, 0.07);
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
  border-color: rgba(111, 168, 160, 0.55);
  background: rgba(111, 168, 160, 0.1);
}
.acao-ativa .acao-icone { background: var(--teal); color: #0e1a18; }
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
</style>
