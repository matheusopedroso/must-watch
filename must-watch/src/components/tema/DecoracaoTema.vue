<script setup>
/*
 * A decoração do tema do momento (utils/temas.js), por cima do app inteiro e sem pegar toque
 * (pointer-events: none). Entra só com um tema valendo — App.vue baixa este arquivo sob demanda.
 *
 *   Halloween  teias nos cantos de cima, uma aranha descendo no fio, aboboras subindo devagar,
 *              morcegos cruzando a tela e uma névoa roxa no pé da página
 *   Natal      pisca-pisca no topo, duas bolas balançando nos cantos e neve caindo
 *   Oscar      dois holofotes varrendo o fundo (atrás do conteúdo), brilhos piscando, confete
 *              dourado caindo e estrelas, claquetes e rolos de filme subindo
 *
 * `animado` false (Perfil → Aparência → Animações do tema, ou o aparelho pedindo menos movimento):
 * fica só o que é parado (teias, pisca-pisca aceso, bolas, holofotes fixos); nada cai nem sobe.
 * No celular entra menos coisa (as que têm .so-pc somem). Tudo em transform/opacity, sem script
 * rodando: o navegador anima sozinho e para quando a aba sai da frente.
 */
import { computed } from 'vue'
import FiguraTema from '@/components/tema/FiguraTema.vue'

defineProps({
  tema: { type: String, required: true }, // 'halloween' | 'natal' | 'oscar'
  animado: { type: Boolean, default: true },
})

/* números "sorteados" sempre iguais (a decoração não pula de lugar a cada tela) */
const sorteio = (semente) => {
  let s = semente
  return () => { s = (s * 9301 + 49297) % 233280; return s / 233280 }
}
function espalhar(qtd, { semente, noCelular, tam: [tamMin, tamMax], dur: [durMin, durMax] }) {
  const r = sorteio(semente)
  return Array.from({ length: qtd }, (_, i) => {
    const dur = durMin + r() * (durMax - durMin)
    return {
      i,
      soPc: i >= noCelular,
      estilo: {
        '--x': `${Math.round(((i + r() * 0.8) / qtd) * 96 + 2)}vw`,
        '--y': `${Math.round(r() * 80 + 8)}vh`,
        '--tam': `${Math.round(tamMin + r() * (tamMax - tamMin))}px`,
        '--dur': `${dur.toFixed(1)}s`,
        '--atraso': `${(-r() * dur).toFixed(1)}s`,
        '--balanco': `${Math.round(8 + r() * 14)}deg`,
        '--deriva': `${Math.round(-30 + r() * 60)}px`,
      },
    }
  })
}

const aboboras = espalhar(6, { semente: 7, noCelular: 3, tam: [34, 60], dur: [26, 40] })
const morcegos = espalhar(3, { semente: 11, noCelular: 2, tam: [36, 56], dur: [16, 26] })
const flocos = espalhar(32, { semente: 3, noCelular: 16, tam: [4, 10], dur: [9, 20] })
const flocosGrandes = espalhar(8, { semente: 5, noCelular: 4, tam: [14, 22], dur: [14, 24] })
const lampadas = computed(() => Array.from({ length: 28 }, (_, i) => ({ i, soPc: i >= 12, cor: ['vermelha', 'verde', 'dourada', 'azul'][i % 4] })))
const brilhos = espalhar(18, { semente: 13, noCelular: 9, tam: [8, 18], dur: [2.4, 4.6] })
const confetes = espalhar(22, { semente: 17, noCelular: 11, tam: [5, 9], dur: [10, 18] })
const subindo = espalhar(5, { semente: 19, noCelular: 2, tam: [26, 40], dur: [30, 44] })
const FIGURAS_OSCAR = ['estrela', 'claquete', 'rolo', 'estrela', 'claquete']
</script>

<template>
  <!-- Oscar: os holofotes ficam ATRÁS do conteúdo (iluminam o fundo, não os cartões) -->
  <div v-if="tema === 'oscar'" class="holofotes" :class="{ parado: !animado }" aria-hidden="true">
    <span class="holofote esq" />
    <span class="holofote dir" />
  </div>

  <div class="decoracao" :class="[`tema-${tema}`, { parado: !animado }]" aria-hidden="true">
    <!-- ── Halloween ── -->
    <template v-if="tema === 'halloween'">
      <span class="nevoa" />
      <FiguraTema nome="teia" class="teia esq" />
      <FiguraTema nome="teia" class="teia dir" />
      <span class="fio"><FiguraTema nome="aranha" class="aranha" /></span>
      <template v-if="animado">
        <span v-for="a in aboboras" :key="`a${a.i}`" class="sobe" :class="{ 'so-pc': a.soPc }" :style="a.estilo">
          <FiguraTema nome="abobora" class="balanca" />
        </span>
        <span v-for="m in morcegos" :key="`m${m.i}`" class="voa" :class="{ 'so-pc': m.soPc }" :style="m.estilo">
          <FiguraTema nome="morcego" />
        </span>
      </template>
    </template>

    <!-- ── Natal ── -->
    <template v-else-if="tema === 'natal'">
      <div class="pisca d-flex">
        <span v-for="l in lampadas" :key="`l${l.i}`" class="trecho" :class="{ 'so-pc': l.soPc }">
          <i class="lampada" :class="[l.cor, `fase-${l.i % 2}`]" />
        </span>
      </div>
      <FiguraTema nome="bola" class="bola esq" />
      <FiguraTema nome="bola" class="bola dir" />
      <template v-if="animado">
        <span v-for="f in flocos" :key="`f${f.i}`" class="cai floco-ponto" :class="{ 'so-pc': f.soPc }" :style="f.estilo" />
        <span v-for="f in flocosGrandes" :key="`g${f.i}`" class="cai" :class="{ 'so-pc': f.soPc }" :style="f.estilo">
          <FiguraTema nome="floco" class="gira" />
        </span>
      </template>
    </template>

    <!-- ── Oscar ── -->
    <template v-else-if="tema === 'oscar'">
      <span v-for="b in brilhos" :key="`b${b.i}`" class="brilho" :class="{ 'so-pc': b.soPc }" :style="b.estilo">
        <FiguraTema nome="brilho" />
      </span>
      <template v-if="animado">
        <span v-for="c in confetes" :key="`c${c.i}`" class="cai confete" :class="[{ 'so-pc': c.soPc }, `confete-${c.i % 3}`]" :style="c.estilo" />
        <span v-for="s in subindo" :key="`s${s.i}`" class="sobe dourado" :class="{ 'so-pc': s.soPc }" :style="s.estilo">
          <FiguraTema :nome="FIGURAS_OSCAR[s.i]" class="balanca" />
        </span>
      </template>
    </template>
  </div>
</template>

<style scoped lang="scss">
.decoracao,
.holofotes {
  position: fixed;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
}
/* por cima do conteúdo e abaixo do menu do topo (50), da barra de baixo (55) e dos modais (200) */
.decoracao { z-index: 45; }
/* atrás do conteúdo (.wrap é 2): só o fundo é iluminado */
.holofotes { z-index: 1; }

@media (max-width: 560px) {
  .so-pc { display: none; }
}

/* ── o que sobe (aboboras, figuras do Oscar): de baixo para cima, balançando ── */
.sobe {
  position: absolute;
  left: var(--x);
  top: 100%;
  width: var(--tam);
  height: var(--tam);
  animation: subir var(--dur) linear var(--atraso) infinite;
  will-change: transform;
}
.balanca { animation: balancar 4.5s ease-in-out infinite alternate; }
@keyframes subir {
  from { transform: translate3d(0, 0, 0); opacity: 0; }
  8% { opacity: 0.92; }
  50% { transform: translate3d(var(--deriva), -60vh, 0); }
  90% { opacity: 0.92; }
  to { transform: translate3d(0, -125vh, 0); opacity: 0; }
}
@keyframes balancar {
  from { transform: rotate(calc(-1 * var(--balanco, 12deg))); }
  to { transform: rotate(var(--balanco, 12deg)); }
}

/* ── o que cai (neve, confete): de cima para baixo, derivando de lado ── */
.cai {
  position: absolute;
  left: var(--x);
  top: -24px;
  width: var(--tam);
  height: var(--tam);
  animation: cair var(--dur) linear var(--atraso) infinite;
  will-change: transform;
}
@keyframes cair {
  from { transform: translate3d(0, 0, 0); }
  50% { transform: translate3d(var(--deriva), 55vh, 0); }
  to { transform: translate3d(0, 110vh, 0); }
}
.gira { animation: girar 9s linear infinite; }
@keyframes girar { to { transform: rotate(360deg); } }

/* ── Halloween ── */
.tema-halloween {
  .teia {
    position: absolute; top: 0; width: 240px; height: 240px;
    color: rgba(var(--cream-rgb), 0.22);
  }
  .teia.esq { left: 0; }
  .teia.dir { right: 0; transform: scaleX(-1); }
  /* a aranha desce e sobe no fio, perto da teia da direita */
  .fio {
    position: absolute; top: 0; right: 132px; width: 1px; height: 120px;
    background: rgba(var(--cream-rgb), 0.35);
    transform-origin: top;
    animation: descer 7s ease-in-out infinite alternate;
  }
  .aranha { position: absolute; bottom: -26px; left: -14px; width: 28px; height: 28px; }
  .nevoa {
    position: absolute; inset: auto 0 0; height: 28vh;
    background: radial-gradient(ellipse 70% 100% at 50% 100%, rgba(150, 90, 220, 0.16), transparent 70%);
  }
  .voa {
    position: absolute; top: var(--y); left: -80px;
    width: var(--tam); height: calc(var(--tam) / 2);
    animation: voar var(--dur) linear var(--atraso) infinite;
    will-change: transform;
  }
  /* o morcego é escuro: um contorno roxo claro para aparecer no fundo roxo */
  .voa { filter: drop-shadow(0 0 4px rgba(200, 150, 255, 0.55)); }
  .voa :deep(.asa) { transform-box: fill-box; animation: bater 0.32s ease-in-out infinite alternate; }
  .voa :deep(.asa-esq) { transform-origin: right center; }
  .voa :deep(.asa-dir) { transform-origin: left center; }
}
@keyframes descer { from { transform: scaleY(0.35); } to { transform: scaleY(1); } }
@keyframes voar {
  from { transform: translate3d(0, 0, 0); }
  25% { transform: translate3d(28vw, -40px, 0); }
  50% { transform: translate3d(56vw, 20px, 0); }
  75% { transform: translate3d(84vw, -30px, 0); }
  to { transform: translate3d(calc(100vw + 160px), 0, 0); }
}
@keyframes bater { from { transform: scaleY(1); } to { transform: scaleY(0.35); } }

/* ── Natal ── */
.tema-natal {
  .pisca { position: absolute; top: 0; left: 0; right: 0; height: 40px; }
  /* cada trecho do fio: uma curva com a lâmpada pendurada no meio */
  .trecho {
    position: relative; flex: 1 1 0; height: 16px;
    border-bottom: 2px solid #1f3a24; border-radius: 0 0 50% 50%;
  }
  .lampada {
    position: absolute; left: 50%; bottom: -14px; width: 8px; height: 13px;
    margin-left: -4px; border-radius: 45% 45% 50% 50%;
    background: var(--cor-lampada); box-shadow: 0 0 10px 2px var(--cor-lampada);
    animation: piscar 1.6s ease-in-out infinite alternate;
  }
  .lampada::before {
    content: ''; position: absolute; top: -4px; left: 1px; width: 6px; height: 5px;
    border-radius: 2px; background: #2b3d2c;
  }
  .lampada.fase-1 { animation-delay: -0.8s; }
  .vermelha { --cor-lampada: #ff5a4f; }
  .verde { --cor-lampada: #59e07c; }
  .dourada { --cor-lampada: #ffd25c; }
  .azul { --cor-lampada: #6ec8ff; }
  .bola {
    position: absolute; top: 30px; width: 34px; height: 41px; color: #d93a3a;
    transform-origin: top center;
    animation: pendulo 3.4s ease-in-out infinite alternate;
  }
  .bola.esq { left: 9%; }
  .bola.dir { right: 9%; color: #2f9d57; animation-delay: -1.7s; }
  .floco-ponto { border-radius: 50%; background: rgba(255, 255, 255, 0.85); box-shadow: 0 0 6px rgba(255, 255, 255, 0.6); }
  .cai :deep(.figura) { color: rgba(255, 255, 255, 0.8); }
}
@keyframes piscar { from { opacity: 0.35; box-shadow: none; } to { opacity: 1; } }
@keyframes pendulo { from { transform: rotate(-9deg); } to { transform: rotate(9deg); } }

/* ── Oscar ── */
.holofote {
  position: absolute; bottom: -10vh; width: 46vw; height: 130vh;
  background: linear-gradient(to top, rgba(255, 228, 160, 0.24), rgba(255, 228, 160, 0.05) 70%, transparent);
  clip-path: polygon(46% 100%, 54% 100%, 100% 0, 0 0);
  transform-origin: 50% 100%;
  filter: blur(6px);
}
.holofote.esq { left: -6vw; animation: varrer 14s ease-in-out infinite alternate; }
.holofote.dir { right: -6vw; animation: varrer 14s ease-in-out -7s infinite alternate-reverse; }
@keyframes varrer { from { transform: rotate(-16deg); } to { transform: rotate(16deg); } }
.holofotes.parado .holofote.esq { animation: none; transform: rotate(12deg); }
.holofotes.parado .holofote.dir { animation: none; transform: rotate(-12deg); }
.tema-oscar {
  .brilho {
    position: absolute; left: var(--x); top: var(--y); width: var(--tam); height: var(--tam);
    color: rgba(255, 223, 140, 0.9);
    animation: cintilar var(--dur) ease-in-out var(--atraso) infinite;
  }
  .confete { border-radius: 1px; height: calc(var(--tam) * 0.45); }
  .confete-0 { background: #f0c45c; }
  .confete-1 { background: #fff1c8; }
  .confete-2 { background: #c99a33; }
  .confete { animation-name: cair-girando; }
  .dourado { color: #e9b949; opacity: 0.45; }
}
.tema-oscar.parado .brilho { animation: none; opacity: 0.5; }
@keyframes cintilar {
  0%, 100% { transform: scale(0.2); opacity: 0; }
  50% { transform: scale(1); opacity: 1; }
}
@keyframes cair-girando {
  from { transform: translate3d(0, 0, 0) rotate(0); }
  50% { transform: translate3d(var(--deriva), 55vh, 0) rotate(360deg); }
  to { transform: translate3d(0, 110vh, 0) rotate(720deg); }
}

/* celular: as teias e as bolas menores, e o fio da aranha mais perto do canto */
@media (max-width: 560px) {
  .tema-halloween .teia { width: 140px; height: 140px; }
  .tema-halloween .fio { right: 72px; height: 90px; }
  .tema-natal .bola { width: 26px; height: 31px; top: 28px; }
  /* longe do voltar e do compartilhar da página do título */
  .tema-natal .bola.esq { left: 26%; }
  .tema-natal .bola.dir { right: 26%; }
  .holofote { width: 80vw; }
}

/* parado: as que ficam param de se mexer (a aranha fica no meio do fio, o pisca-pisca aceso) */
.parado {
  .fio, .bola, .lampada, .balanca { animation: none; }
  .lampada { opacity: 0.9; }
}
@media (prefers-reduced-motion: reduce) {
  .decoracao *, .holofote { animation: none !important; }
}
</style>
