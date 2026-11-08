<script setup>
/*
 * "A voz que mais te acompanhou": o dublador que mais aparece nos títulos do período, com os
 * pôsteres desses títulos, e os seguintes numa lista. Vem de composables/useRetrospectiva.js.
 *   estado: 'carregando' | 'pronto' | 'indisponivel' (aí a seção nem aparece)
 */
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { irPara, rotaPessoa } from '@/utils/rotasPessoa'
import FotoPessoa from '@/components/FotoPessoa.vue'
import { imagem } from '@/services/tmdb/imagens'
import { useUiStore } from '@/stores/ui'
import { contar } from '@/utils/retrospectiva'

const props = defineProps({
  topo: { type: Array, default: () => [] },
  estado: { type: String, default: 'carregando' },
})
const router = useRouter()
const ui = useUiStore()

// as outras vozes que o esqueleto reserva: o topo traz 5 (composables/useRetrospectiva.js → MAX_VOZES)
const OUTRAS_ESPERADAS = 4

const primeira = computed(() => props.topo[0] || null)
const outras = computed(() => props.topo.slice(1))
const abrirDublador = (v) => irPara(router, rotaPessoa(v?.id))
</script>

<template>
  <section v-if="estado !== 'indisponivel'" class="vozes" aria-labelledby="retro-voz">
    <p id="retro-voz" class="sobre">A voz que mais te acompanhou</p>

    <!-- o esqueleto tem o desenho da seção pronta (foto de 96, nome, a fileira de pôsteres e as
         linhas das outras vozes, com as mesmas classes): ao chegar, a seção não muda de tamanho e
         o que vem embaixo não pula. Antes faltavam as outras vozes (~270px de pulo) -->
    <template v-if="estado === 'carregando'">
      <div class="voz-principal radius-default d-grid gap-default p-default" aria-hidden="true">
        <div class="d-flex align-center gap-default">
          <div class="esqueleto radius-full foto-esqueleto" />
          <div class="d-grid gap-sx flex-1"><div class="esqueleto linha nome-esq" /><div class="esqueleto linha curta" /></div>
        </div>
        <div class="posteres d-flex gap-sx">
          <div v-for="n in 5" :key="n" class="poster esqueleto radius-sx" />
        </div>
      </div>
      <ol class="outras d-grid gap-sx lista-limpa" aria-hidden="true">
        <li v-for="n in OUTRAS_ESPERADAS" :key="n">
          <span class="outra radius-default d-flex align-center gap-default">
            <span class="posicao">{{ n + 1 }}</span>
            <span class="esqueleto radius-full foto-outra-esq" />
            <span class="esqueleto linha nome-outra-esq" />
          </span>
        </li>
      </ol>
    </template>

    <p v-else-if="!primeira" class="vazio">
      Ainda não há dublagens cadastradas o bastante para os títulos deste período. Quanto mais o
      índice cresce, mais vozes aparecem aqui.
    </p>

    <template v-else>
      <article class="voz-principal radius-default d-grid gap-default p-default">
        <button class="quem d-flex align-center gap-default" type="button" @click="abrirDublador(primeira)">
          <FotoPessoa :foto="primeira.pessoa.foto" :alt="primeira.pessoa.nome" :pessoa-id="primeira.pessoa.id" :tamanho="96" />
          <span class="d-grid gap-sx">
            <strong class="nome">{{ primeira.pessoa.nome }}</strong>
            <span class="conta">esteve em <b>{{ contar(primeira.total, 'título', 'títulos') }}</b> que você viu</span>
          </span>
        </button>
        <div class="posteres d-flex gap-sx" role="group" aria-label="Os títulos com essa voz">
          <button
            v-for="t in primeira.titulos"
            :key="t.chave"
            class="poster radius-sx overflow-hidden"
            type="button"
            :aria-label="`Abrir ${t.titulo}`"
            :title="t.titulo"
            @click="ui.abrirDetalhes(t)"
          >
            <img v-if="t.poster" :src="imagem(t.poster, 's')" alt="" loading="lazy" />
            <span v-else class="sem-poster p-sx">{{ t.titulo }}</span>
          </button>
        </div>
      </article>

      <ol v-if="outras.length" class="outras d-grid gap-sx lista-limpa" :start="2">
        <li v-for="(v, i) in outras" :key="v.id">
          <button class="outra radius-default d-flex align-center gap-default" type="button" @click="abrirDublador(v)">
            <span class="posicao">{{ i + 2 }}</span>
            <FotoPessoa :foto="v.pessoa.foto" :alt="v.pessoa.nome" :pessoa-id="v.pessoa.id" :tamanho="40" />
            <span class="nome-outra">{{ v.pessoa.nome }}</span>
            <span class="conta-outra">{{ contar(v.total, 'título', 'títulos') }}</span>
          </button>
        </li>
      </ol>
    </template>
  </section>
</template>

<style scoped>
.vozes { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; }
.sobre { margin: 0; color: var(--gold); font-family: var(--ui); font-size: 0.75rem; font-weight: 800; letter-spacing: 0.12em; text-transform: uppercase; }
.vazio { margin: 0; color: var(--muted); font-size: 0.875rem; }
.voz-principal {
  grid-template-columns: minmax(0, 1fr); /* a fileira de pôsteres rola por dentro, não alarga o cartão */
  border: 1px solid rgba(var(--gold-rgb), 0.3);
  background: radial-gradient(120% 140% at 0% 0%, rgba(var(--gold-rgb), 0.16), rgba(var(--ink-2-rgb), 0.6) 60%);
}
.quem { padding: 0; border: 0; background: none; color: inherit; text-align: left; cursor: pointer; }
.quem > span { min-width: 0; }
.nome { overflow-wrap: anywhere; font-family: var(--display); font-size: clamp(1.5rem, 4vw, 2rem); line-height: 1.1; }
.quem:hover .nome { color: var(--gold); }
.conta { color: var(--muted); font-size: 0.875rem; }
.conta b { color: var(--cream); }
.posteres { overflow-x: auto; scrollbar-width: none; }
.posteres::-webkit-scrollbar { display: none; }
.poster {
  flex: 0 0 64px;
  aspect-ratio: 2 / 3;
  padding: 0;
  border: 1px solid rgba(var(--cream-rgb), 0.1);
  background: var(--ink-2);
  cursor: pointer;
}
.poster img { display: block; width: 100%; height: 100%; object-fit: cover; transition: scale 0.6s cubic-bezier(0.2, 0.8, 0.2, 1); }
@media (hover: hover) and (pointer: fine) {
  .poster:hover { border-color: rgba(var(--gold-rgb), 0.6); }
  .poster:hover img { scale: 1.05; }
}
.sem-poster { display: grid; place-items: center; height: 100%; color: var(--muted); font-size: 0.6875rem; text-align: center; }
.outra {
  width: 100%;
  padding: 8px 16px 8px 8px;
  border: 1px solid rgba(var(--cream-rgb), 0.08);
  background: rgba(var(--cream-rgb), 0.03);
  color: var(--cream);
  text-align: left;
  cursor: pointer;
}
.outra:hover { border-color: rgba(var(--gold-rgb), 0.4); }
span.outra { cursor: default; pointer-events: none; } /* a do esqueleto */
.posicao { width: 24px; color: var(--muted); font-family: var(--display); text-align: center; }
.nome-outra { flex: 1; min-width: 0; overflow: hidden; font-weight: 700; text-overflow: ellipsis; white-space: nowrap; }
.conta-outra { color: var(--muted); font-size: 0.75rem; white-space: nowrap; }
.foto-esqueleto { flex: 0 0 96px; width: 96px; height: 96px; }
.foto-outra-esq { flex: 0 0 40px; width: 40px; height: 40px; }
.nome-outra-esq { flex: 0 1 160px; }
.linha { height: 16px; width: 60%; border-radius: 999px; }
.linha.curta { width: 40%; }
.nome-esq { height: 32px; }
.flex-1 { flex: 1; }
</style>
