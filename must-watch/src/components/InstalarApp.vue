<script setup>
import { ref } from 'vue'
import { useInstalacaoStore } from '@/stores/instalacao'
import { useUiStore } from '@/stores/ui'

const instalacao = useInstalacaoStore()
const ui = useUiStore()
const mostrandoPassos = ref(false)

async function instalar() {
  const aceitou = await instalacao.instalar()
  if (aceitou) ui.avisar('Must Watch instalado ✓')
}
</script>

<template>
  <section v-if="instalacao.modo" class="aj-card">
    <div class="aj-topo">
      <span class="aj-icone"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="2" width="10" height="20" rx="2" /><path d="M12 8v6" /><path d="m9.5 11.5 2.5 2.5 2.5-2.5" /></svg></span>
      <div class="aj-textos">
        <div class="aj-titulo-linha">
          <h3 class="aj-titulo">Instalar o app</h3>
        </div>
        <p class="aj-desc">Abra o Must Watch direto da tela inicial, em tela cheia.</p>
      </div>
    </div>

    <div class="aj-corpo">
      <div class="aj-acoes">
        <button v-if="instalacao.modo === 'prompt'" class="btn primary radius-md medium full-width" @click="instalar">Instalar Must Watch</button>
        <button v-else class="btn secondary radius-md medium full-width" @click="mostrandoPassos = !mostrandoPassos">
          {{ mostrandoPassos ? 'Esconder passo a passo' : 'Como instalar' }}
        </button>
      </div>
      <ol v-if="mostrandoPassos && instalacao.modo !== 'prompt'" class="aj-passos">
        <template v-if="instalacao.modo === 'ios'">
          <li>Abra este site no <b>Safari</b>.</li>
          <li>Toque em <b>Compartilhar</b> (o quadrado com a seta para cima).</li>
          <li>Escolha <b>Adicionar à Tela de Início</b>.</li>
        </template>
        <template v-else>
          <li>Abra o <b>menu do navegador</b> (os três pontinhos).</li>
          <li>Toque em <b>Instalar app</b> ou <b>Adicionar à tela inicial</b>.</li>
          <li>Se a opção não aparecer, abra o site no <b>Chrome</b>.</li>
        </template>
      </ol>
    </div>
  </section>
</template>

<style scoped>
.aj-passos {
margin: 0;
padding: 16px 16px 16px 32px;
border-radius: 8px;
  background: rgba(244, 237, 224, 0.04);
font-size: 12px;
  line-height: 1.8;
  color: var(--muted);
}
.aj-passos b {
  color: var(--cream);
}
</style>
