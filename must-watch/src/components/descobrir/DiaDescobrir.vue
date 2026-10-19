<script setup>
/*
 * Um ponto da linha do tempo do Descobrir: o rótulo (dia, ou bloco do Cinema) e, dentro, uma
 * faixa por linha (streaming, loja, semana de estreia…). Sem estar pronto, o esqueleto com a
 * altura de um dia típico (a página não pula) ou o "Tentar de novo".
 *
 *   dia:   { rotulo, estado: 'pronto' | 'pendente' | 'carregando' | 'erro', linhas }
 *   linha: { chave, nome, logo?, icone?: 'loja' | 'cinema' | 'calendario', itens }
 *
 * Quem carrega é a tela (DescobrirView, CinemaDescobrir): para observar o esqueleto, ela usa o
 * elemento do componente ($el).
 */
import TrilhoComSetas from '@/components/TrilhoComSetas.vue'
import CartaoNovidade from '@/components/CartaoNovidade.vue'
import { imagem } from '@/services/tmdb/imagens'

defineProps({
  dia: { type: Object, required: true },
})
const emit = defineEmits(['tentar'])

/* linha sem logo: um ícone do que ela é */
const ICONES = {
  loja: ['M6 7h12l-1 13H7L6 7Z', 'M9 7a3 3 0 0 1 6 0'],
  cinema: ['M4 11h16v8a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-8Z', 'M4 11V6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v5', 'm8 5 2.5 6m3-6 2.5 6'],
  calendario: ['M5 6h14a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1Z', 'M4 10h16M8 4v4m8-4v4'],
}
</script>

<template>
  <section v-if="dia.estado === 'pronto'" class="dia">
    <h2 class="dia-titulo"><span class="ponto" aria-hidden="true"></span>{{ dia.rotulo }}</h2>

    <div v-for="linha in dia.linhas" :key="linha.chave" class="linha">
      <h3 class="servico">
        <img v-if="linha.logo" loading="lazy" :src="imagem(linha.logo, 'p')" alt="" class="servico-logo" />
        <span v-else class="servico-logo servico-icone" aria-hidden="true">
          <svg viewBox="0 0 24 24"><path v-for="d in ICONES[linha.icone || 'loja']" :key="d" :d="d" /></svg>
        </span>
        {{ linha.nome }}
        <small>{{ linha.itens.length }}</small>
      </h3>
      <TrilhoComSetas largura="140px" largura-movel="112px" espaco-movel="10px" :rotulo="linha.nome">
        <CartaoNovidade v-for="m in linha.itens" :key="`${linha.chave}-${m.chave}`" :midia="m" :mostrar-onde="false" />
      </TrilhoComSetas>
    </div>
  </section>

  <section v-else class="dia dia-esqueleto" :aria-busy="dia.estado !== 'erro'" :aria-label="`Carregando ${dia.rotulo}`">
    <h2 class="dia-titulo"><span class="ponto ponto-esqueleto" aria-hidden="true"></span>{{ dia.rotulo }}</h2>
    <p v-if="dia.estado === 'erro'" class="vazio">
      Não foi possível carregar.
      <button class="pilula destaque" type="button" @click="emit('tentar')">Tentar de novo</button>
    </p>
    <div v-for="l in 2" v-else :key="`esq-linha-${l}`" class="linha">
      <h3 class="servico">
        <span class="esqueleto servico-logo"></span>
        <span class="esqueleto esq-texto esq-servico"></span>
      </h3>
      <div class="trilho-esqueleto">
        <div v-for="c in 8" :key="c" class="esq-cartao">
          <div class="esqueleto esq-poster"></div>
          <div class="esqueleto esq-texto esq-titulo"></div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
/* linha do tempo: um traço vertical liga os dias e as linhas de cada dia */
.dia { position: relative; margin-left: 8px; padding: 24px 0 8px 24px; border-left: 1px solid rgba(var(--gold-rgb), 0.22); }
.dia-titulo {
  position: relative; margin: 0 0 8px; color: var(--gold);
  font-family: var(--ui); font-size: 12px; font-weight: 800; letter-spacing: 0.16em; text-transform: uppercase;
}
.ponto {
  position: absolute; left: -31px; top: 50%; width: 13px; height: 13px; transform: translateY(-50%);
  border-radius: 50%; background: var(--gold); box-shadow: 0 0 0 4px rgba(var(--gold-rgb), 0.15);
}
.linha { position: relative; padding-top: 16px; }
/* ramo saindo da linha do tempo até a linha */
.linha::before {
  content: ''; position: absolute; left: -24px; top: 30px; width: 14px; border-top: 1px solid rgba(var(--gold-rgb), 0.22);
}
.servico {
  display: flex; align-items: center; gap: 8px; margin: 0 0 16px;
  font-family: var(--display); font-size: 1.15rem;
}
.servico small { color: var(--muted); font-family: var(--ui); font-size: 11px; font-weight: 700; }
.servico-logo { width: 28px; height: 28px; flex: 0 0 auto; border-radius: 8px; object-fit: cover; }
.servico-icone { display: grid; place-items: center; background: rgba(244, 237, 224, 0.06); }
.servico-icone svg { width: 15px; height: 15px; fill: none; stroke: var(--muted); stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }

/* esqueleto: mesmas medidas dos cartões reais, para a tela não pular ao carregar */
.trilho-esqueleto { display: grid; grid-auto-flow: column; grid-auto-columns: 140px; gap: 16px; overflow: hidden; padding-bottom: 8px; }
.esq-cartao { display: grid; gap: 8px; }
.esq-poster { aspect-ratio: 2 / 3; border-radius: 12px; }
.esq-texto { display: block; height: 12px; border-radius: 6px; }
.esq-titulo { width: 80%; }
.esq-servico { width: 120px; height: 16px; }
.ponto-esqueleto { animation: pulsar 1.3s ease-in-out infinite; }
@keyframes pulsar { 50% { opacity: 0.4; } }
.vazio { margin: 32px 0; color: var(--muted); text-align: center; font-size: 13px; }

@media (max-width: 560px) {
  .dia { padding-left: 16px; }
  .ponto { left: -23px; width: 11px; height: 11px; }
  .linha::before { left: -16px; width: 9px; top: 28px; }
  .servico { font-size: 1rem; }
  .servico-logo { width: 24px; height: 24px; }
  .trilho-esqueleto { grid-auto-columns: 112px; gap: 8px; }
}
</style>
