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
  <section v-if="instalacao.modo" class="cfg-card instalar">
    <div class="instalar-topo">
      <img src="/icon-192.png" alt="" class="instalar-icone" />
      <div>
        <h3>Instalar o app</h3>
        <p class="cfg-desc">Abra o Must Watch direto da tela inicial, em tela cheia, como um app.</p>
      </div>
    </div>

    <!-- Chrome / Edge / Samsung Internet: abre a janela de instalação do navegador -->
    <button v-if="instalacao.modo === 'prompt'" class="btn btn-ouro instalar-btn" @click="instalar">
      Instalar Must Watch
    </button>

    <!-- Safari e navegadores sem o evento: mostra o passo a passo -->
    <template v-else>
      <button class="btn btn-contorno instalar-btn" @click="mostrandoPassos = !mostrandoPassos">
        {{ mostrandoPassos ? 'Esconder passo a passo' : 'Como instalar' }}
      </button>
      <ol v-if="mostrandoPassos" class="instalar-passos">
        <template v-if="instalacao.modo === 'ios'">
          <li>Abra este site no <b>Safari</b>.</li>
          <li>Toque no botão <b>Compartilhar</b> (o quadrado com a seta para cima).</li>
          <li>Escolha <b>Adicionar à Tela de Início</b> e confirme.</li>
        </template>
        <template v-else>
          <li>Abra o <b>menu do navegador</b> (os três pontinhos).</li>
          <li>Toque em <b>Instalar app</b> ou <b>Adicionar à tela inicial</b>.</li>
          <li>Se a opção não aparecer, abra o site no <b>Chrome</b>.</li>
        </template>
      </ol>
    </template>
  </section>
</template>

<style scoped>
.instalar-topo {
  display: flex;
  gap: 14px;
  align-items: flex-start;
}
.instalar-icone {
  width: 48px;
  height: 48px;
  border-radius: 12px;
  flex: 0 0 auto;
}
.instalar h3 {
  margin: 0 0 4px;
}
.instalar-btn {
  margin-top: 16px;
  width: 100%;
}
.instalar-passos {
  margin: 14px 0 0;
  padding-left: 20px;
  font-size: 13px;
  line-height: 1.7;
  color: var(--muted);
}
.instalar-passos b {
  color: var(--cream);
}
</style>
