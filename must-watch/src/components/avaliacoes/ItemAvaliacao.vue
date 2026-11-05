<script setup>
/*
 * Uma avaliação na lista da página (titulo/SecaoAvaliacoes.vue): a foto, o nome e quando; as
 * estrelas com a nota (meia a 5; no banco, 0 a 10) e a da dublagem; o comentário (longo: cortado
 * com "Ver mais"; com spoiler: desfocado até a pessoa pedir) e as tags.
 *   a sua: "Editar" (abre a caixa de avaliar, avaliacoes/CaixaAvaliacao.vue)
 *   admin: "Ocultar" / "Mostrar" (a oculta continua na lista dele, apagada)
 * As regras (estrelas, data, corte do texto) ficam em utils/listaAvaliacoes.js.
 */
import { computed, ref } from 'vue'
import AvatarVoz from '@/components/AvatarVoz.vue'
import IconeApp from '@/components/IconeApp.vue'
import EstrelasDaNota from '@/components/avaliacoes/EstrelasDaNota.vue'
import { dataDaAvaliacao, estrelasComVirgula, notaEmEstrelas, textoLongo } from '@/utils/listaAvaliacoes'

const props = defineProps({
  avaliacao: { type: Object, required: true },
  admin: { type: Boolean, default: false },
  moderando: { type: Boolean, default: false },
})
const emit = defineEmits(['editar', 'moderar'])

const a = computed(() => props.avaliacao)
const fotoFalhou = ref(false)
const spoilerAberto = ref(false)
const textoAberto = ref(false)

const escondido = computed(() => a.value.spoiler && !spoilerAberto.value)
const longo = computed(() => textoLongo(a.value.descricao))
const quando = computed(() => dataDaAvaliacao(a.value.atualizadoEm))
</script>

<template>
  <article class="item-avaliacao d-flex gap-default p-bl-default" :class="{ oculto: a.oculto }">
    <span class="foto radius-full">
      <img v-if="a.foto && !fotoFalhou" class="img-cobrir" :src="a.foto" alt="" loading="lazy" referrerpolicy="no-referrer" @error="fotoFalhou = true" />
      <AvatarVoz v-else :nome="a.nome" redondo />
    </span>

    <div class="corpo d-grid gap-sx">
      <header class="d-flex align-center flex-wrap gap-sx">
        <strong class="nome">{{ a.nome }}</strong>
        <span v-if="a.isMine" class="selo-voce radius-pilula">Você</span>
        <span v-if="quando" class="data">{{ quando }}</span>
        <span v-if="a.oculto" class="selo-oculto radius-pilula">Oculta pela moderação</span>
        <span class="acoes d-flex gap-sx m-l-auto">
          <button v-if="a.isMine" class="acao" type="button" @click="emit('editar')">Editar</button>
          <button v-if="admin && !a.isMine" class="acao" type="button" :disabled="moderando" @click="emit('moderar', a)">
            {{ moderando ? 'Salvando…' : a.oculto ? 'Mostrar' : 'Ocultar' }}
          </button>
        </span>
      </header>

      <div class="notas d-flex align-center flex-wrap gap-sx">
        <EstrelasDaNota :valor="notaEmEstrelas(a.nota) || 0" class="estrelas-item" />
        <span class="nota-numero">{{ estrelasComVirgula(notaEmEstrelas(a.nota)) }}</span>
        <span v-if="a.notaDublagem" class="nota-dublagem d-inline-flex align-center gap-sx" title="Nota da dublagem, de 5 estrelas">
          <IconeApp nome="microfone" />Dublagem <b class="nota-numero">{{ estrelasComVirgula(a.notaDublagem) }}</b>
        </span>
      </div>

      <div v-if="a.descricao || a.tags?.length" class="conteudo" :class="{ escondido }">
        <p v-if="a.descricao" class="texto" :class="{ cortado: longo && !textoAberto }" :aria-hidden="escondido || undefined">{{ a.descricao }}</p>
        <button v-if="longo && !escondido" class="ver-mais" type="button" :aria-expanded="textoAberto" @click="textoAberto = !textoAberto">
          {{ textoAberto ? 'Ver menos' : 'Ver mais' }}
        </button>
        <div v-if="a.tags?.length" class="tags d-flex flex-wrap gap-sx" :aria-hidden="escondido || undefined">
          <span v-for="t in a.tags" :key="t" class="tag radius-pilula">{{ t }}</span>
        </div>
        <!-- spoiler: desfocado, com o botão por cima -->
        <button v-if="escondido" class="mostrar-spoiler d-inline-flex align-center gap-sx radius-pilula" type="button" @click="spoilerAberto = true">
          <IconeApp nome="olho" />Contém spoiler · Mostrar
        </button>
      </div>
    </div>
  </article>
</template>

<style scoped>
.item-avaliacao + .item-avaliacao { border-top: 1px solid rgba(var(--cream-rgb), 0.08); }
.item-avaliacao.oculto { opacity: 0.5; }
.foto { position: relative; flex: 0 0 auto; width: 40px; height: 40px; overflow: hidden; background: var(--ink-2); }
.corpo { flex: 1 1 auto; min-width: 0; }
.nome { font-family: var(--ui); font-size: 0.875rem; font-weight: 800; color: var(--cream); }
.data { color: var(--muted); font-size: 0.75rem; }
.selo-voce, .selo-oculto { padding: 2px 8px; font-size: var(--texto-min); font-weight: 800; letter-spacing: 0.04em; }
.selo-voce { background: rgba(var(--gold-rgb), 0.16); color: var(--gold); }
.selo-oculto { background: rgba(var(--erro-rgb), 0.16); color: var(--erro); }
.acao, .ver-mais {
  padding: 0; border: 0; background: none; color: var(--muted); cursor: pointer;
  font-family: var(--ui); font-size: 0.75rem; font-weight: 700;
}
.acao:hover, .ver-mais:hover { color: var(--cream); }
.acao:disabled { opacity: 0.6; cursor: default; }
.ver-mais { justify-self: start; color: var(--cream); }

.notas { font-family: var(--ui); }
.estrelas-item { font-size: 0.875rem; }
.nota-numero { color: var(--gold); font-size: 0.75rem; font-weight: 800; }
.nota-dublagem { color: var(--muted); font-size: 0.75rem; font-weight: 700; }
.nota-dublagem svg { width: 14px; height: 14px; stroke: var(--gold); stroke-width: 1.8; }

.conteudo { position: relative; display: grid; gap: 8px; }
.texto {
  margin: 0; max-width: 72ch; color: rgba(var(--cream-rgb), 0.88); font-size: 0.875rem; line-height: 1.6;
  white-space: pre-line; overflow-wrap: anywhere;
}
.texto.cortado { display: -webkit-box; -webkit-line-clamp: 4; -webkit-box-orient: vertical; overflow: hidden; }
.tag { padding: 4px 8px; background: rgba(var(--cream-rgb), 0.06); color: var(--muted); font-size: 0.75rem; font-weight: 600; }
/* spoiler: o texto desfocado embaixo (dá a ideia do tamanho), o botão no meio */
.escondido { min-height: 48px; }
.escondido .texto, .escondido .tags { filter: blur(6px); user-select: none; pointer-events: none; }
.escondido .texto { display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.mostrar-spoiler {
  position: absolute; top: 50%; left: 0; transform: translateY(-50%);
  height: 32px; padding: 0 16px; border: 1px solid rgba(var(--cream-rgb), 0.16);
  background: rgba(var(--vidro-rgb), 0.9); color: var(--cream); cursor: pointer;
  font-family: var(--ui); font-size: 0.75rem; font-weight: 700;
}
.mostrar-spoiler:hover { border-color: rgba(var(--cream-rgb), 0.32); }
.mostrar-spoiler svg { width: 16px; height: 16px; }
</style>
