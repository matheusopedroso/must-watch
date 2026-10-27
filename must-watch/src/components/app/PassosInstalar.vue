<script setup>
/*
 * O passo a passo de instalar, do navegador de quem abriu (ou de outro, escolhido em /instalar):
 * cada passo com o desenho do botão que a pessoa vai procurar na tela. Dentro do Instagram,
 * WhatsApp etc., os passos levam para o navegador de verdade, com "Abrir no Chrome" (Android) e
 * "Copiar link" — o link é o de /instalar, que lá mostra os passos daquele navegador.
 * Os passos de cada navegador: utils/instalacao.js (passosParaInstalar).
 * Quem usa: BannerInstalar.vue e views/InstalarView.vue.
 */
import { computed } from 'vue'
import IconeApp from '@/components/IconeApp.vue'
import { useInstalacaoStore } from '@/stores/instalacao'
import { useUiStore } from '@/stores/ui'
import { copiarTexto } from '@/utils/compartilharLink'
import { passosParaInstalar } from '@/utils/instalacao'
import { linkChromeAndroid } from '@/utils/navegador'

// info: { sistema, navegador, app, versaoSafari } (utils/navegador.js); sem ela, o deste aparelho
const props = defineProps({ info: { type: Object, default: null } })

const instalacao = useInstalacaoStore()
const ui = useUiStore()
const guia = computed(() => passosParaInstalar(props.info || instalacao.navegador))

// "**assim**" → negrito, sem v-html
const partes = (texto) => texto.split('**').map((t, i) => ({ t, negrito: i % 2 === 1 }))

const linkInstalar = `${window.location.origin}/instalar`
const linkChrome = linkChromeAndroid(linkInstalar)

async function copiar() {
  try {
    await copiarTexto(linkInstalar)
    ui.avisar('Link copiado ✓ Cole no navegador.')
  } catch {
    ui.avisar(`Não deu para copiar. O link é ${linkInstalar}`)
  }
}
</script>

<template>
  <div class="d-grid gap-default">
    <ol class="passos d-grid gap-sx p-sx radius-sx">
      <li v-for="(p, i) in guia.passos" :key="i" class="d-flex align-center gap-default">
        <span class="desenho d-flex flex-center radius-sx"><IconeApp :nome="p.icone" /></span>
        <span>
          <template v-for="(parte, j) in partes(p.texto)" :key="j"><b v-if="parte.negrito">{{ parte.t }}</b><template v-else>{{ parte.t }}</template></template>
        </span>
      </li>
    </ol>
    <p v-if="guia.nota" class="nota">{{ guia.nota }}</p>
    <div v-if="guia.acoes.length" class="d-flex flex-wrap gap-sx">
      <a v-if="guia.acoes.includes('chrome')" class="btn primary radius-md smaller" :href="linkChrome">Abrir no Chrome</a>
      <button v-if="guia.acoes.includes('copiar')" class="btn contorno smaller d-flex align-center gap-sx" type="button" @click="copiar">
        <IconeApp nome="copiar" class="icone-copiar" />
        Copiar link
      </button>
    </div>
  </div>
</template>

<style scoped>
.passos {
  margin: 0;
  list-style: none;
  background: rgba(var(--cream-rgb), 0.04);
  color: var(--muted);
  font-size: 13px;
  line-height: 1.5;
}
.passos b { color: var(--cream); }
.desenho {
  flex: 0 0 32px;
  height: 32px;
  border: 1px solid rgba(var(--gold-rgb), 0.3);
  background: rgba(var(--gold-rgb), 0.08);
}
.desenho svg, .icone-copiar { width: 16px; height: 16px; fill: none; stroke: var(--gold); stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.desenho :deep(circle) { fill: var(--gold); stroke: none; }
.icone-copiar { stroke: currentColor; }
.nota { margin: 0; color: var(--muted); font-size: 12px; line-height: 1.5; }
</style>
