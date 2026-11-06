<script setup>
/*
 * "Continuar assistindo" na Início: só a faixa (cabeçalho, trilho, cartões e o menu "⋮").
 *
 *   composables/useFilaContinuar.js    quais cartões, em que ordem (consulta o TMDB só o necessário)
 *   composables/useAcoesContinuar.js   abrir, visto, já assisti, pausar, remover
 *   utils/cartaoContinuar.js           as regras, puras e testadas
 */
import { nextTick, ref, watch } from 'vue'
import ModalAcoes from './ModalAcoes.vue'
import CabecalhoSecao from './CabecalhoSecao.vue'
import IconeApp from './IconeApp.vue'
import { imagem } from '@/services/tmdb/imagens'
import { useTrilho } from '@/composables/useTrilho'
import { useFilaContinuar } from '@/composables/useFilaContinuar'
import { useAcoesContinuar } from '@/composables/useAcoesContinuar'
import { useSpoiler } from '@/composables/useSpoiler'

const { itens, carregando, temHistorico } = useFilaContinuar()
/* o próximo episódio é um que você não viu: com o escudo de spoiler (composables/useSpoiler.js),
   a cena da série no lugar da imagem dele */
const spoiler = useSpoiler()
const imagemDe = (item) => (item.tipo === 'serie' && item.cenaSerie && item.episodio && spoiler.protegido(item.chave, item.temporada, item.episodio)
  ? item.cenaSerie
  : item.imagem)
const { continuar, itemMenu, opcoesMenu, escolherMenu, marcarVisto } = useAcoesContinuar()

// setas do cabeçalho + arrastar com o mouse (o clique depois de arrastar não abre o cartão)
const trilhoRef = ref(null)
const trilho = useTrilho(trilhoRef)
// rolagem e tamanho da tela o useTrilho já acompanha; aqui, quando os cartões chegam
watch(() => itens.value.length, () => nextTick(trilho.atualizar))
</script>

<template>
  <!-- sem nada para continuar (tudo visto, removido ou pausado), a faixa some em vez de ficar vazia -->
  <section
    v-if="temHistorico && (carregando || itens.length)"
    class="continuar"
    aria-labelledby="continuar-titulo"
  >
    <CabecalhoSecao
      id="continuar"
      titulo="Continuar Assistindo"
      secao-inicio="continuar"
      :total="carregando ? null : itens.length"
      rotulo-voltar="Voltar títulos de continuar assistindo"
      rotulo-avancar="Avançar títulos de continuar assistindo"
      :pode-voltar="trilho.podeVoltar.value"
      :pode-avancar="trilho.podeAvancar.value"
      @voltar="trilho.rolar(-1)"
      @avancar="trilho.rolar(1)"
    >
      <!-- o ▶ precisa de um empurrão para ficar centrado no círculo -->
      <template #icone><span class="cabecalho-secao-icone play" aria-hidden="true">▶</span></template>
    </CabecalhoSecao>

    <div
      ref="trilhoRef"
      class="continuar-trilho d-grid gap-default"
      :class="{ arrastando: trilho.arrastando.value }"
      aria-label="Filmes e séries para continuar assistindo"
      v-on="trilho.eventos"
    >
      <template v-if="carregando && !itens.length">
        <div v-for="n in 5" :key="n" class="continuar-item esqueleto-item" aria-hidden="true">
          <div class="esqueleto imagem-esqueleto"></div>
          <div class="esqueleto linha-titulo"></div>
          <div class="esqueleto linha-meta"></div>
        </div>
      </template>

      <article
        v-for="(item, i) in itens"
        v-else
        :key="`${item.chave}-${item.temporada || 0}-${item.episodio || 0}`"
        class="continuar-item cartao-vivo"
        @click="continuar(item)"
      >
        <!-- a capa e os botões por cima dela (⋮ no alto, "visto" embaixo, como nos cartões de título) -->
        <div class="position-relative">
          <button
            class="continuar-capa capa-viva"
            type="button"
            :aria-label="`Abrir ${item.titulo}`"
            @click.stop="continuar(item)"
          >
            <img
              v-if="item.imagem"
              v-surgir
              :src="trilho.pedeImagem(i) ? imagem(imagemDe(item), 'g') : undefined"
              :alt="`Imagem de ${item.titulo}`"
              loading="lazy"
            />
            <div v-else class="capa-vazia">sem imagem</div>

            <!-- selo no padrão dos cards do app (CartaoNovidade): estreia do próximo episódio
                 ou a duração; temporada/episódio já aparecem embaixo do card -->
            <span v-if="item.estreia" class="capa-selo estreia">Próximo: {{ item.estreia }}</span>
            <span v-else-if="item.progresso" class="capa-selo progresso">{{ item.progresso }}%</span>
            <span v-else-if="item.duracao" class="capa-selo">{{ item.duracao }}</span>

            <!-- quanto falta, na borda de baixo da capa (Trakt → /sync/playback) -->
            <span
              v-if="item.progresso"
              class="barra-progresso"
              role="img"
              :aria-label="`${item.progresso}% assistido`"
            >
              <i :style="{ width: `${Math.min(100, item.progresso)}%` }"></i>
            </span>
          </button>
          <button
            class="menu-pontos"
            type="button"
            :aria-label="`Opções de ${item.titulo}`"
            @click.stop="itemMenu = item"
          >
            ⋮
          </button>
          <!-- marcar o episódio como visto: o mesmo botão redondo do canto dos cartões de título -->
          <button
            v-if="item.tipo === 'serie' && item.temporada && !item.estreia"
            class="botao-redondo position-absolute inset-b-sx inset-r-sx z-index-3"
            type="button"
            :aria-label="`Marcar ${item.etiqueta} como visto`"
            :title="`Marcar ${item.etiqueta} como visto`"
            @click.stop="marcarVisto(item)"
          >
            <IconeApp nome="olho" />
          </button>
        </div>

        <h3 class="nome-vivo m-t-sx" :title="item.titulo">{{ item.titulo }}</h3>

        <p class="continuar-meta">
          {{ item.etiqueta }}
          <span v-if="item.detalhe" class="ponto">·</span>
          {{ item.detalhe }}
        </p>
      </article>
    </div>
  </section>

  <!-- menu "⋮" do card -->
  <ModalAcoes
    :aberto="Boolean(itemMenu)"
    :titulo="itemMenu?.titulo"
    :subtitulo="itemMenu?.tipo === 'serie' && itemMenu?.temporada ? `${itemMenu.etiqueta} · ${itemMenu.detalhe}` : ''"
    :opcoes="opcoesMenu"
    @escolher="escolherMenu"
    @fechar="itemMenu = null"
  />
</template>

<style scoped>
.continuar {
  /* largura do container da página (HomeView) */
  margin-bottom: 32px;
  /* Reserva o espaço da seção antes das respostas do TMDB chegarem.
     Assim o skeleton entra no primeiro paint e o conteúdo não causa layout shift. */
  min-height: 218px;
}

.continuar-trilho {
  grid-auto-flow: column;
  grid-auto-columns: calc((100% - (var(--faixa-cenas) - 1) * 16px) / var(--faixa-cenas)); /* 3, 4 ou 5 por vez (--faixa-cenas) */
  overflow-x: auto;
  scrollbar-width: none;
  scroll-snap-type: x proximity;
  padding: 0 0 4px;
}

.continuar-trilho::-webkit-scrollbar { display: none; }

/* arrastar com o mouse (no celular o dedo já rola) */
@media (hover: hover) and (pointer: fine) {
  .continuar-trilho { cursor: grab; }
}
.continuar-trilho.arrastando {
  cursor: grabbing;
  scroll-snap-type: none;
  user-select: none;
}
.continuar-trilho.arrastando .continuar-item,
.continuar-trilho.arrastando .continuar-capa { cursor: grabbing; }

.continuar-item {
  min-width: 0;
  scroll-snap-align: start;
  cursor: pointer;
  animation: subir .28s ease both;
}

.continuar-capa {
  position: relative;
  display: block;
  width: 100%;
  aspect-ratio: 16 / 9;
padding: 0;
  overflow: hidden;
  border: 0;
border-radius: var(--raio-sx);
  background: var(--ink-2);
  cursor: pointer;
}

.continuar-capa img,
.capa-vazia {
  width: 100%;
  height: 100%;
  display: block;
  object-fit: cover;
}

.capa-vazia {
  display: grid;
  place-items: center;
  color: var(--muted);
font-size: 0.75rem;
  text-transform: uppercase;
  letter-spacing: .08em;
}

.continuar-capa::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(to top, rgba(14, 12, 13, .55), transparent 50%);
  pointer-events: none;
}

/* selo do card: mesmo do CartaoNovidade (Descobrir) */
.capa-selo {
  position: absolute;
  left: 8px;
  bottom: 8px;
  z-index: 2;
  padding: 4px 8px;
  border-radius: var(--raio-pilula);
  background: rgba(var(--veu-rgb), 0.82);
  color: var(--cream);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  font-family: var(--ui);
  font-size: var(--texto-min);
  font-weight: 800;
  letter-spacing: 0.08em;
  line-height: 1.2;
  text-transform: uppercase;
  white-space: nowrap;
}
.capa-selo.estreia {
  background: var(--gold);
  color: var(--sobre-destaque);
}
/* a porcentagem fica em dourado discreto: é informação, não chamada para ação */
.capa-selo.progresso { color: var(--gold); }

/* a barra global (_barra-progresso.scss), reta e colada no pé da capa */
.barra-progresso {
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  z-index: 2;
  border-radius: 0;
  background: rgba(var(--veu-rgb), 0.62);
}

.continuar-item {
  position: relative;
}
/* botão "⋮" por cima da imagem (fora do botão da capa) */
.menu-pontos {
  position: absolute;
top: 4px;
right: 4px;
  z-index: 3;
  width: 32px;
  height: 32px;
padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: #fff;
font-size: 1.5rem;
  line-height: 1;
  text-shadow: 0 1px 8px rgba(0, 0, 0, .55);
  cursor: pointer;
}
.menu-pontos:hover {
  background: rgba(var(--ink-rgb), 0.45);
}

.continuar-item h3 {
  min-width: 0;
  margin-bottom: 0;
  color: var(--cream);
font-size: 0.75rem;
  line-height: 1.2;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.continuar-meta {
margin: 4px 0 0;
  color: var(--muted);
font-size: 0.75rem;
  line-height: 1.25;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ponto {
margin: 0 4px;
  color: #7c747a;
}

.esqueleto-item {
  cursor: default;
}

.imagem-esqueleto {
  width: 100%;
  aspect-ratio: 16 / 9;
border-radius: var(--raio-sx);
}

.linha-titulo,
.linha-meta {
margin-top: 8px;
  height: 10px;
  border-radius: var(--raio-pilula);
}

.linha-titulo { width: 82%; }
.linha-meta { width: 57%; height: 8px; margin-top: 8px; }

@media (max-width: 899px) {
  .continuar {
    min-height: 205px;
  }

  .continuar-trilho {
    grid-auto-columns: calc((100% - 16px) / 2);
  }
}

@media (max-width: 560px) {
  .continuar {
    min-height: 184px;
  }

  /* celular: 1 card e meio na tela (o meio card mostra que dá para rolar) */
  .continuar-trilho {
    grid-auto-columns: calc((100% - 16px) / 1.5);
  }
}

</style>
