<script setup>
/*
 * Cartão de uma pessoa do elenco (página do título e página do episódio).
 * Mostra foto, nome, personagem e, quando houver, os botões de dublagem:
 *   - "DUBLADOR" / "DUBLADORES" + quantidade: ver os dubladores. Conta só os do personagem do ator:
 *     os de outros papéis do mesmo ator (anime: a seiyū da Nami também faz a Aphelandra) ficam na
 *     dica e no modal, em grupos (utils/papelDublador.js → dubladoresDoCartao). No celular, só o
 *     ícone redondo com a quantidade no canto (as informações ficam juntas e ele já chama atenção)
 *   - microfone: editar os dubladores (admin) ou sugerir dublador/estúdio (usuário com acesso)
 * O slot "extra" fica ao lado do nome; o slot "acoes", com os botões da direita ("73 episódios",
 * "4 personagens": botão redondo com a quantidade no canto, assets/components/_acao-contagem.scss).
 *
 * Acessibilidade: o cartão inteiro abre a pessoa no clique, mas não é um <button> (os botões de
 * dublagem ficariam dentro dele, fora do alcance do teclado). No teclado e no leitor de tela, quem
 * abre é o botão do nome; os outros são botões de verdade, cada um com o seu nome.
 */
import { RouterLink } from 'vue-router'
import IconeApp from '@/components/IconeApp.vue'
import FotoPessoa from '@/components/FotoPessoa.vue'
import { computed } from 'vue'
import { dubladoresDoCartao } from '@/utils/papelDublador'

const props = defineProps({
  pessoa: { type: Object, required: true },       // { id, nome, personagem, foto, nomeLatino?, soPersonagem? }
  dubladores: { type: Array, default: () => [] },
  podeEditar: { type: Boolean, default: false },
  podeSugerir: { type: Boolean, default: false },
  rotuloEditar: { type: String, default: '' }, // o que o microfone faz, quando não é editar/adicionar dublador
  // a página do personagem (utils/personagensDaObra.js → rotaPersonagem): com ela, o nome dele vira link
  rotaPersonagem: { type: Object, default: null },
  // a wiki diz "Por identificar": ainda não se sabe quem dubla (sem card de dublador)
  porIdentificar: { type: Boolean, default: false },
})
const emit = defineEmits(['abrir', 'ver-dubladores', 'editar-dubladores', 'sugerir'])

const contagem = computed(() => dubladoresDoCartao(props.dubladores, props.pessoa))
const qtd = computed(() => contagem.value.contados.length)
const tituloVer = () => {
  const base = qtd.value === 1 ? `Dublador: ${contagem.value.contados[0].nome}` : `Ver os ${qtd.value} dubladores`
  const outros = contagem.value.outros
  return outros ? `${base} (+${outros} em ${outros === 1 ? 'outro papel' : 'outros papéis'})` : base
}
</script>

<template>
  <div class="pessoa lista-longa-item" style="--altura-estimada: 76px" @click="emit('abrir', pessoa)">
    <FotoPessoa :foto="pessoa.foto" :alt="pessoa.nome || pessoa.personagem" :pessoa-id="pessoa.soNoApp ? null : pessoa.id" />

    <div class="pessoa-info">
      <div class="pessoa-titulo">
        <!-- "só o personagem" (sem ator: utils/pessoaLocal.js): o personagem no lugar do nome -->
        <button v-if="pessoa.soPersonagem" class="nome pessoa-abrir" type="button" @click.stop="emit('abrir', pessoa)">{{ pessoa.personagem }}</button>
        <button v-else class="nome pessoa-abrir" type="button" @click.stop="emit('abrir', pessoa)">{{ pessoa.nomeLatino || pessoa.nome }}<small v-if="pessoa.nomeLatino" class="nome-original txt-color-muted">{{ pessoa.nome }}</small></button>
        <slot name="extra" />
      </div>
      <!-- o nome da dublagem brasileira, quando a ficha tem; o do crédito original fica na dica -->
      <span v-if="pessoa.soPersonagem" class="personagem txt-color-muted" title="A dublagem só diz o personagem e a voz: sem ator no elenco">Personagem, sem ator</span>
      <RouterLink
        v-else-if="pessoa.personagem && rotaPersonagem"
        class="personagem personagem-link"
        :to="rotaPersonagem"
        :title="pessoa.personagemOriginal ? `Ver ${pessoa.personagem} (no original: ${pessoa.personagemOriginal})` : `Ver ${pessoa.personagem}`"
        @click.stop
      >{{ pessoa.personagem }}</RouterLink>
      <span v-else-if="pessoa.personagem" class="personagem" :title="pessoa.personagemOriginal ? `No original: ${pessoa.personagemOriginal}` : null">{{ pessoa.personagem }}</span>
      <span v-if="porIdentificar && !dubladores.length" class="por-identificar" title="Na Dublagem Wiki, o dublador deste personagem ainda está como &quot;por identificar&quot;">Dublador não identificado</span>
    </div>

    <slot name="acoes" />
    <button
      v-if="dubladores.length"
      class="acao-ver"
      type="button"
      :title="tituloVer()"
      :aria-label="tituloVer()"
      @click.stop="emit('ver-dubladores', pessoa)"
    >
      <svg class="traco" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2" /></svg>
      <span class="rotulo">{{ qtd === 1 ? 'Dublador' : 'Dubladores' }}</span>
      <span v-if="qtd > 1" class="acao-qtd" aria-hidden="true">{{ qtd }}</span>
    </button>
    <button
      v-if="!podeEditar && podeSugerir && pessoa.id"
      class="acao-dublagem"
      type="button"
      title="Sugerir dublador ou estúdio"
      aria-label="Sugerir dublador ou estúdio"
      @click.stop="emit('sugerir', pessoa)"
    >
      <svg class="traco" viewBox="0 0 24 24" aria-hidden="true">
        <rect x="9" y="3" width="6" height="11" rx="3" />
        <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
        <path d="M18 2v4M16 4h4" />
      </svg>
    </button>
    <button
      v-if="podeEditar && pessoa.id"
      class="acao-dublagem"
      type="button"
      :title="rotuloEditar || (dubladores.length ? 'Editar dubladores' : 'Adicionar dublador')"
      :aria-label="rotuloEditar || (dubladores.length ? 'Editar dubladores' : 'Adicionar dublador')"
      @click.stop="emit('editar-dubladores', pessoa)"
    >
      <IconeApp nome="microfone" />
    </button>

    <IconeApp nome="seta-direita" class="pessoa-seta" />
  </div>
</template>

<style scoped>
.pessoa {
  --foto-tamanho: 48px;
  display: flex; align-items: center; gap: 16px; width: 100%; padding: 8px;
  border-radius: var(--raio); background: rgba(var(--cream-rgb), 0.03); border: 1px solid rgba(var(--cream-rgb), 0.06);
  font: inherit; color: inherit; text-align: left; cursor: pointer;
}
.pessoa:hover, .pessoa:focus-within { border-color: rgba(var(--gold-rgb), 0.46); background: rgba(var(--gold-rgb), 0.07); outline: none; }
svg { stroke: var(--muted); stroke-width: 1.8; }
.pessoa-info { min-width: 0; flex: 1; }
.pessoa-titulo { display: flex; align-items: center; justify-content: space-between; gap: 16px; min-width: 0; }
/* o nome é o botão que abre a pessoa (teclado e leitor de tela), com o visual do texto */
.pessoa-abrir { padding: 0; border: 0; background: none; color: inherit; text-align: left; cursor: pointer; }
/* alvo de toque de 24 px (WCAG 2.5.8): o nome e o "73 episódios" ficam um embaixo do outro no celular */
.nome.pessoa-abrir { display: flex; flex-wrap: wrap; align-items: center; min-height: 24px; }
.nome { display: block; min-width: 0; font-family: var(--ui); font-size: 0.875rem; line-height: 1.2; font-weight: 700; }
.nome-original { margin-left: 8px; font-size: var(--texto-min); font-weight: 600; }
.personagem { display: block; margin-top: 4px; color: var(--muted); font-family: var(--ui); font-size: var(--texto-min); line-height: 1.3; }
/* o personagem com página: o mesmo texto, sublinhado leve; dourado ao passar o mouse */
.por-identificar { display: block; margin-top: 4px; color: var(--gold); font-family: var(--ui); font-size: var(--texto-min); font-style: italic; opacity: 0.8; }
.personagem-link { width: fit-content; text-decoration: underline; text-underline-offset: 3px; text-decoration-color: rgba(var(--cream-rgb), 0.2); }
.personagem-link:hover { color: var(--gold); text-decoration-color: currentColor; }
.acao-dublagem {
  position: relative; flex: 0 0 auto; display: grid; place-items: center; width: 30px; height: 30px;
  border-radius: 50%; border: 1px solid rgba(var(--cream-rgb), 0.12); background: none; padding: 0; cursor: pointer;
}
.acao-dublagem svg { width: 15px; height: 15px; }
.acao-dublagem:hover { border-color: var(--gold); }
.acao-dublagem:hover svg { stroke: var(--gold); }
/* Botão "DUBLADORES": pílula com texto, para ficar claro do que se trata */
.acao-ver {
  flex: 0 0 auto; display: inline-flex; align-items: center; gap: 8px; height: 30px; padding: 0 8px 0 8px;
  border-radius: var(--raio-pilula); border: 1px solid rgba(var(--gold-rgb), 0.45); background: rgba(var(--gold-rgb), 0.08);
  color: var(--gold); font-family: var(--ui); font-size: var(--texto-min); font-weight: 800;
  letter-spacing: 0.1em; text-transform: uppercase; white-space: nowrap; cursor: pointer;
}
.acao-ver:hover { background: rgba(var(--gold-rgb), 0.18); border-color: var(--gold); }
.acao-ver svg { width: 14px; height: 14px; stroke: var(--gold); }
.acao-qtd {
  min-width: 20px; height: 20px; padding: 0 4px; border-radius: var(--raio-pilula); background: var(--gold); color: var(--sobre-destaque);
  font-size: var(--texto-min); font-weight: 800; line-height: 20px; text-align: center; letter-spacing: 0;
}
.pessoa-seta { width: 17px; height: 17px; flex: 0 0 auto; }

/* Estilo do conteúdo do slot "extra" (ex.: botão de episódios) */
.pessoa-titulo :slotted(.pessoa-extra) {
  flex: 0 0 auto; display: inline-flex; align-items: center; min-height: 24px; border: 0; background: transparent; padding: 0; cursor: pointer;
  color: var(--muted); font-family: var(--ui); font-size: var(--texto-min); line-height: 1; font-weight: 700;
  letter-spacing: 0.08em; text-transform: uppercase; white-space: nowrap;
}
.pessoa-titulo :slotted(.pessoa-extra:hover) { color: var(--gold); text-decoration: underline; text-underline-offset: 3px; }

@media (max-width: 760px) {
  .pessoa { gap: 8px; padding: 8px 8px 8px 8px; }
  .pessoa { --foto-tamanho: 44px; }
  .pessoa-titulo { flex-direction: column; align-items: flex-start; gap: 4px; }
  .nome { font-size: 0.8438rem; }
  .pessoa-titulo :slotted(.pessoa-extra) { font-size: var(--texto-min); letter-spacing: 0.06em; }
  .acao-dublagem { width: 28px; height: 28px; }
  /* celular: volta ao ícone redondo, quantidade em bolinha no canto */
  .acao-ver { position: relative; justify-content: center; width: 28px; height: 28px; padding: 0; gap: 0; }
  .acao-ver svg { width: 13px; height: 13px; }
  .rotulo { display: none; }
  .acao-qtd {
    position: absolute; top: -5px; right: -5px; min-width: 15px; height: 15px; padding: 0 4px;
    font-size: var(--texto-min); line-height: 15px;
  }
  .acao-dublagem svg { width: 13px; height: 13px; }
  .pessoa-seta { width: 14px; height: 14px; }
}
</style>
