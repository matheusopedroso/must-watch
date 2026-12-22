<script setup>
/*
 * O card de um ator na aba Elenco em cards (titulo/AbaElencoCards.vue): a foto em pé, como os retratos da
 * página do dublador (pessoa/RetratoVoz.vue), o nome e o personagem; com dublagem, a "fotinha redonda" do
 * dublador no canto de baixo da foto (como os rostos dos personagens no canto do pôster em "Títulos
 * dublados": PilhaPersonagens.vue) e a linha "Voz: Nome ›" embaixo.
 *
 * Dois botões irmãos (nunca um dentro do outro): o do ator (a foto, o nome) abre a pessoa; o das vozes (a
 * fotinha e a linha, juntas) abre o modal de dubladores da página. O das vozes tem cara de clicável (pedido
 * do dono): cor de destaque, sublinhado e "›"; no hover/foco a fotinha cresce e ganha a borda de destaque;
 * no toque, o pressionado.
 * `comAcoes` (admin, editor e quem pode sugerir): o "⋮" no canto de cima da foto, como nos personagens da página
 * do dublador (pessoa/AbaPersonagens.vue); emite `acoes` e quem usa abre o menu (adicionar/editar ou sugerir o
 * dublador à mão, ver as vozes, os episódios, o ator).
 *   pessoa: { id, nome, personagem, foto, nomeLatino?, soNoApp? } (com a foto do cadastro: comFotoLocal)
 */
import { computed } from 'vue'
import BotaoMaisAcoes from '@/components/BotaoMaisAcoes.vue'
import AvatarVoz from '@/components/AvatarVoz.vue'
import FotoPessoa from '@/components/FotoPessoa.vue'
import { imagem } from '@/services/tmdb/imagens'
import { fotoOk, aoFalharFoto } from '@/utils/fotosQuebradas'
import { idDaPessoa } from '@/utils/pessoaLocal'
import { plural } from '@/utils/numeros'
import { rotuloDasVozes } from '@/utils/elencoDoCarrossel'

const props = defineProps({
  pessoa: { type: Object, required: true },
  dubladores: { type: Array, default: () => [] },
  episodios: { type: Number, default: 0 }, // série: em quantos episódios o ator aparece
  comAcoes: { type: Boolean, default: false },
})
const emit = defineEmits(['abrir', 'ver-dubladores', 'acoes', 'episodios'])
// o ator só do app (sem página no TMDB) não abre nada: a foto não tem cara de botão
const abre = computed(() => Boolean(props.pessoa.id) && !props.pessoa.soNoApp)

// "só o personagem" (sem ator: utils/pessoaLocal.js): o personagem no lugar do nome
const nome = computed(() => (props.pessoa.soPersonagem ? props.pessoa.personagem : props.pessoa.nomeLatino || props.pessoa.nome))
const legenda = computed(() => (props.pessoa.soPersonagem ? 'Personagem, sem ator' : props.pessoa.personagem))
const rotulo = computed(() => rotuloDasVozes(props.dubladores))
const fotinhas = computed(() => props.dubladores.slice(0, 3))
const dicaDasVozes = computed(() => props.dubladores.map((d) => d.nome).join(', '))
</script>

<template>
  <div class="cartao-elenco d-grid gap-sx">
    <div class="foto-area position-relative">
      <button class="foto radius-default p-0" type="button" :disabled="!abre" :aria-label="`${nome}${legenda ? `, ${legenda}` : ''}`" @click="emit('abrir', pessoa)">
        <!-- as iniciais ficam embaixo e a foto entra por cima quando chega: o quadro nunca fica vazio -->
        <AvatarVoz :nome="nome" />
        <img v-if="fotoOk(pessoa.foto)" v-surgir referrerpolicy="no-referrer" class="sobre-iniciais" :src="imagem(pessoa.foto, 'c')" alt="" loading="lazy" @error="aoFalharFoto($event, pessoa.foto)" />
      </button>
      <!-- as ações do card (adicionar/editar ou sugerir o dublador à mão…): quem usa abre o menu -->
      <!-- o mesmo "⋮" dos cards da lista de dubladores (DubladoresView: BotaoMaisAcoes compacto, com o vidro escuro) -->
      <BotaoMaisAcoes v-if="comAcoes" class="acoes" compacto :rotulo="`Ações de ${nome}`" @click="emit('acoes', pessoa)" />
      <!-- a fotinha redonda do dublador (até 3, encavaladas): parte do botão das vozes -->
      <button v-if="dubladores.length" class="fotinhas d-flex p-0" type="button" tabindex="-1" aria-hidden="true" :title="dicaDasVozes" @click="emit('ver-dubladores', pessoa)">
        <FotoPessoa v-for="d in fotinhas" :key="idDaPessoa(d) || d.nome" class="fotinha" :foto="d.foto" :alt="d.nome" :pessoa-id="idDaPessoa(d)" :tamanho="32" />
      </button>
    </div>

    <button class="nome p-0" type="button" tabindex="-1" aria-hidden="true" :disabled="!abre" @click="emit('abrir', pessoa)">{{ nome }}</button>
    <small v-if="legenda" class="personagem txt-color-muted">{{ legenda }}</small>
    <button
      v-if="rotulo"
      class="vozes d-flex align-center gap-sx p-0"
      type="button"
      :title="dicaDasVozes"
      :aria-label="`Ver as vozes de ${nome}: ${dicaDasVozes}`"
      @click="emit('ver-dubladores', pessoa)"
    >
      <span class="vozes-texto">{{ rotulo }}</span><span aria-hidden="true">›</span>
    </button>
    <!-- série: em quantos episódios; abre a lista deles (o mesmo modal da lista de antes) -->
    <button v-if="episodios" class="episodios p-0" type="button" :aria-label="`Ver os ${plural(episodios, 'episódio', 'episódios')} de ${nome}`" @click="emit('episodios', pessoa)">{{ plural(episodios, 'episódio', 'episódios') }}</button>
  </div>
</template>

<style scoped>
.cartao-elenco { align-content: start; min-width: 0; grid-template-columns: minmax(0, 1fr); }
.cartao-elenco button { border: 0; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
/* a foto: o mesmo quadro dos retratos da página do dublador (pessoa/RetratoVoz.vue) */
.foto {
  position: relative;
  display: grid;
  width: 100%;
  aspect-ratio: 3 / 4;
  overflow: hidden;
  border: 1px solid rgba(var(--cream-rgb), 0.12) !important;
  background: var(--ink-2) !important;
  box-shadow: 0 12px 28px rgba(0, 0, 0, 0.45);
  transition: border-color 0.2s, transform 0.2s;
}
.foto img { position: absolute; inset: 0; display: block; width: 100%; height: 100%; object-fit: cover; object-position: center 20%; }
.foto:hover, .foto:focus-visible { border-color: rgba(var(--gold-rgb), 0.5) !important; transform: translateY(-2px); }
.cartao-elenco .nome { font-size: 0.875rem; font-weight: 700; line-height: 1.3; color: var(--cream); overflow-wrap: anywhere; }
.personagem { font-size: 0.75rem; line-height: 1.3; }
.episodios { justify-self: start; font-size: 0.75rem !important; color: var(--muted) !important; text-decoration: underline; text-decoration-color: rgba(var(--cream-rgb), 0.25); text-underline-offset: 4px; }
.episodios:hover, .episodios:focus-visible { color: var(--cream) !important; }
.cartao-elenco button:disabled { cursor: default; }
.foto:disabled:hover { border-color: rgba(var(--cream-rgb), 0.12) !important; transform: none; }

/* a fotinha do dublador: canto de baixo à direita da foto, como .faixa-personagens (FaixaTitulos.vue) */
.fotinhas { position: absolute; right: 8px; bottom: 8px; z-index: 1; }
.fotinha { border: 2px solid var(--ink); box-shadow: 0 4px 12px rgba(0, 0, 0, 0.5); transition: transform 0.15s, border-color 0.15s; }
.fotinha + .fotinha { margin-left: -8px; }
/* a linha das vozes: tem cara de link (destaque, sublinhado, "›") */
.vozes { justify-self: start; max-width: 100%; color: var(--gold) !important; font-size: 0.75rem !important; font-weight: 700; transition: color 0.15s, transform 0.15s; }
.vozes-texto { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-decoration: underline; text-underline-offset: 4px; text-decoration-color: rgba(var(--gold-rgb), 0.5); }

/* o feedback das vozes (a linha e a fotinha respondem juntas: o mesmo botão para quem toca) */
.cartao-elenco:has(.vozes:hover, .vozes:focus-visible, .fotinhas:hover) .fotinha { transform: scale(1.08); border-color: var(--gold); }
.cartao-elenco:has(.vozes:hover, .vozes:focus-visible, .fotinhas:hover) .vozes { color: var(--cream) !important; }
.cartao-elenco:has(.vozes:hover, .vozes:focus-visible, .fotinhas:hover) .vozes-texto { text-decoration-color: currentColor; }
.vozes:active, .fotinhas:active { transform: scale(0.96); }

/* o "⋮": o vidro escuro dos cards da lista de dubladores (DubladoresView.vue → .acoes) */
.acoes {
  position: absolute; top: 8px; right: 8px; z-index: 1;
  border: 1px solid rgba(var(--cream-rgb), 0.16) !important; background: rgba(var(--ink-rgb), 0.72) !important; color: var(--cream) !important;
  backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px);
}
.acoes:hover { background: rgba(var(--ink-rgb), 0.9) !important; border-color: rgba(var(--gold-rgb), 0.5) !important; }
@media (prefers-reduced-motion: reduce) {
  .foto, .fotinha, .vozes { transition: none; }
}
</style>
