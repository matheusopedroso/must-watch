<script setup>
/*
 * Cartão de uma pessoa do elenco (página do título e página do episódio).
 * Mostra foto, nome, personagem e, quando houver, os botões de dublagem:
 *   - "DUBLADOR" / "DUBLADORES" + quantidade: ver os dubladores (todos). No celular, só o ícone
 *     redondo com a quantidade no canto (as informações ficam juntas e ele já chama atenção)
 *   - microfone: editar os dubladores (admin) ou sugerir dublador/estúdio (usuário com acesso)
 * O slot "extra" fica ao lado do nome (ex.: "73 episódios" nas séries).
 */
import { imagem } from '@/services/tmdb'

const props = defineProps({
  pessoa: { type: Object, required: true },       // { id, nome, personagem, foto }
  dubladores: { type: Array, default: () => [] },
  podeEditar: { type: Boolean, default: false },
  podeSugerir: { type: Boolean, default: false },
})
const emit = defineEmits(['abrir', 'ver-dubladores', 'editar-dubladores', 'sugerir'])

const tituloVer = () => (props.dubladores.length === 1
  ? `Dublador: ${props.dubladores[0].nome}`
  : `Ver os ${props.dubladores.length} dubladores`)
</script>

<template>
  <button class="pessoa" type="button" @click="emit('abrir', pessoa)">
    <img v-if="pessoa.foto" :src="imagem(pessoa.foto, 'm')" :alt="pessoa.nome" loading="lazy" />
    <div v-else class="sem-foto" aria-hidden="true">
      <svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>
    </div>

    <div class="pessoa-info">
      <div class="pessoa-titulo">
        <span class="nome">{{ pessoa.nome }}</span>
        <slot name="extra" />
      </div>
      <span v-if="pessoa.personagem" class="personagem">{{ pessoa.personagem }}</span>
    </div>

    <span
      v-if="dubladores.length"
      class="acao-ver"
      role="button"
      :title="tituloVer()"
      :aria-label="tituloVer()"
      @click.stop="emit('ver-dubladores', pessoa)"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2" /></svg>
      <span class="rotulo">{{ dubladores.length === 1 ? 'Dublador' : 'Dubladores' }}</span>
      <span v-if="dubladores.length > 1" class="acao-qtd">{{ dubladores.length }}</span>
    </span>
    <span
      v-if="!podeEditar && podeSugerir && pessoa.id"
      class="acao-dublagem"
      role="button"
      title="Sugerir dublador ou estúdio"
      aria-label="Sugerir dublador ou estúdio"
      @click.stop="emit('sugerir', pessoa)"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="9" y="3" width="6" height="11" rx="3" />
        <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
        <path d="M18 2v4M16 4h4" />
      </svg>
    </span>
    <span
      v-if="podeEditar && pessoa.id"
      class="acao-dublagem"
      role="button"
      :title="dubladores.length ? 'Editar dubladores' : 'Adicionar dublador'"
      :aria-label="dubladores.length ? 'Editar dubladores' : 'Adicionar dublador'"
      @click.stop="emit('editar-dubladores', pessoa)"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="9" y="3" width="6" height="11" rx="3" />
        <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
      </svg>
    </span>

    <svg class="pessoa-seta" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>
  </button>
</template>

<style scoped>
.pessoa {
  display: flex; align-items: center; gap: 12px; width: 100%; padding: 10px;
  border-radius: 14px; background: rgba(244, 237, 224, 0.03); border: 1px solid rgba(244, 237, 224, 0.06);
  font: inherit; color: inherit; text-align: left; cursor: pointer;
}
.pessoa:hover, .pessoa:focus-visible { border-color: rgba(232, 184, 75, 0.46); background: rgba(232, 184, 75, 0.07); outline: none; }
.pessoa img, .sem-foto {
  width: 48px; height: 48px; flex: 0 0 auto; border-radius: 50%; object-fit: cover;
  background: var(--ink-2); display: grid; place-items: center;
}
svg { fill: none; stroke: var(--muted); stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.sem-foto svg { width: 20px; height: 20px; }
.pessoa-info { min-width: 0; flex: 1; }
.pessoa-titulo { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-width: 0; }
.nome { display: block; min-width: 0; font-family: var(--ui); font-size: 13px; line-height: 1.2; font-weight: 700; }
.personagem { display: block; margin-top: 3px; color: var(--muted); font-family: var(--ui); font-size: 10.5px; line-height: 1.3; }
.acao-dublagem {
  position: relative; flex: 0 0 auto; display: grid; place-items: center; width: 30px; height: 30px;
  border-radius: 50%; border: 1px solid rgba(244, 237, 224, 0.12); cursor: pointer;
}
.acao-dublagem svg { width: 15px; height: 15px; }
.acao-dublagem:hover { border-color: var(--gold); }
.acao-dublagem:hover svg { stroke: var(--gold); }
/* Botão "DUBLADORES": pílula com texto, para ficar claro do que se trata */
.acao-ver {
  flex: 0 0 auto; display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 10px 0 9px;
  border-radius: 999px; border: 1px solid rgba(232, 184, 75, 0.45); background: rgba(232, 184, 75, 0.08);
  color: var(--gold); font-family: var(--ui); font-size: 10.5px; font-weight: 800;
  letter-spacing: 0.1em; text-transform: uppercase; white-space: nowrap; cursor: pointer;
}
.acao-ver:hover { background: rgba(232, 184, 75, 0.18); border-color: var(--gold); }
.acao-ver svg { width: 14px; height: 14px; stroke: var(--gold); }
.acao-qtd {
  min-width: 17px; height: 17px; padding: 0 4px; border-radius: 999px; background: var(--gold); color: #231803;
  font-size: 9.5px; font-weight: 800; line-height: 17px; text-align: center; letter-spacing: 0;
}
.pessoa-seta { width: 17px; height: 17px; flex: 0 0 auto; }

/* Estilo do conteúdo do slot "extra" (ex.: botão de episódios) */
.pessoa-titulo :slotted(.pessoa-extra) {
  flex: 0 0 auto; border: 0; background: transparent; padding: 0; cursor: pointer;
  color: var(--muted); font-family: var(--ui); font-size: 11px; line-height: 1; font-weight: 700;
  letter-spacing: 0.08em; text-transform: uppercase; white-space: nowrap;
}
.pessoa-titulo :slotted(.pessoa-extra:hover) { color: var(--gold); text-decoration: underline; text-underline-offset: 3px; }

@media (max-width: 760px) {
  .pessoa { gap: 10px; padding: 10px 8px 10px 10px; }
  .pessoa img, .sem-foto { width: 44px; height: 44px; }
  .pessoa-titulo { flex-direction: column; align-items: flex-start; gap: 2px; }
  .nome { font-size: 13.5px; }
  .pessoa-titulo :slotted(.pessoa-extra) { font-size: 10px; letter-spacing: 0.06em; }
  .acao-dublagem { width: 28px; height: 28px; }
  /* celular: volta ao ícone redondo, quantidade em bolinha no canto */
  .acao-ver { position: relative; justify-content: center; width: 28px; height: 28px; padding: 0; gap: 0; }
  .acao-ver svg { width: 13px; height: 13px; }
  .rotulo { display: none; }
  .acao-qtd {
    position: absolute; top: -5px; right: -5px; min-width: 15px; height: 15px; padding: 0 3px;
    font-size: 9px; line-height: 15px;
  }
  .acao-dublagem svg { width: 13px; height: 13px; }
  .pessoa-seta { width: 14px; height: 14px; }
}
</style>
