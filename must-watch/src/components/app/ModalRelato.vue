<script setup>
/*
 * "Reportar um problema" (menu do perfil, tela do Perfil e rodapé): a pessoa escolhe o tipo e
 * escreve; a tela em que estava, a versão do app e o aparelho vão juntos sem ela digitar
 * (utils/relatos.js). Vai para Admin → Relatos. Montado no App.vue no primeiro uso.
 */
import CaixaAviso from '@/components/CaixaAviso.vue'
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import ModalBase from '@/components/ModalBase.vue'
import { useUiStore } from '@/stores/ui'
import { MAX_TEXTO_RELATO, TIPOS_RELATO, aparelhoResumido, contextoDoRelato, podeEnviarRelato } from '@/utils/relatos'

const ui = useUiStore()
const route = useRoute()

const tipo = ref('problema')
const texto = ref('')
const enviando = ref(false)
const erro = ref('')
let ultimoEnvio = 0

const dica = computed(() => TIPOS_RELATO.find((t) => t.id === tipo.value)?.dica || '')
// a tela em que a pessoa estava quando abriu (o modal não muda a rota)
const contexto = computed(() => contextoDoRelato({
  rota: route.fullPath,
  // o título da página na tela (o nome do filme, da pessoa…); sem ele, o da aba
  titulo: document.querySelector('main h1')?.textContent?.trim() || document.title,
  versao: __APP_VERSAO__,
  build: __APP_BUILD__,
  aparelho: aparelhoResumido(navigator.userAgent, {
    largura: window.innerWidth,
    altura: window.innerHeight,
    instalado: window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true,
  }),
}))

watch(() => ui.relatoAberto, (aberto) => {
  if (!aberto) return
  // na página de um título, "Dublagem errada" é o mais provável
  tipo.value = route.name === 'detalhes' || route.name === 'episodio' || route.name === 'temporada' ? 'dublagem' : 'problema'
  erro.value = ''
}, { immediate: true })

async function enviar() {
  if (enviando.value || !texto.value.trim()) return
  const { pode, espera } = podeEnviarRelato(ultimoEnvio)
  if (!pode) { erro.value = `Acabou de enviar um: tente de novo em ${espera} s.`; return }
  enviando.value = true
  erro.value = ''
  try {
    const { criarRelato } = await import('@/repositorios/relatos')
    const ok = await criarRelato({ tipo: tipo.value, texto: texto.value, contexto: contexto.value })
    if (!ok) throw new Error('sem conexão')
    ultimoEnvio = Date.now()
    texto.value = ''
    ui.fecharRelato()
    ui.avisar('Recebido! Obrigado por ajudar a melhorar o app ✓')
  } catch (e) {
    erro.value = `Não foi possível enviar agora (${e?.message || e}).`
  } finally {
    enviando.value = false
  }
}
</script>

<template>
  <ModalBase :aberto="ui.relatoAberto" :camada="300" rotulo="Reportar um problema" @fechar="ui.fecharRelato()">
    <h2 class="titulo txt-align-center">Reportar um problema</h2>
    <p class="descricao txt-color-muted txt-align-center">
      Algo estranho, uma dublagem errada ou uma ideia: tudo ajuda nesta fase de testes.
    </p>

    <div class="d-flex flex-wrap justify-center gap-sx" role="radiogroup" aria-label="Tipo">
      <button
        v-for="t in TIPOS_RELATO"
        :key="t.id"
        class="chip"
        :class="{ ativo: tipo === t.id }"
        type="button"
        role="radio"
        :aria-checked="tipo === t.id"
        @click="tipo = t.id"
      >{{ t.rotulo }}</button>
    </div>

    <label class="rotulo txt-color-muted" for="texto-relato">Conte o que aconteceu</label>
    <textarea
      id="texto-relato"
      v-model="texto"
      class="campo area"
      rows="5"
      :maxlength="MAX_TEXTO_RELATO"
      :placeholder="dica"
    ></textarea>
    <!-- o que vai junto, à vista: ninguém manda dado sem saber -->
    <p class="junto txt-color-muted">Vai junto: {{ contexto.tela || contexto.rota }} · versão {{ contexto.versao || '?' }} · {{ contexto.aparelho }}</p>

    <CaixaAviso v-if="erro" class="m-t-default" tipo="erro">{{ erro }}</CaixaAviso>

    <div class="d-flex justify-end gap-sx m-t-default">
      <button class="btn-secundario" type="button" :disabled="enviando" @click="ui.fecharRelato()">Cancelar</button>
      <button class="btn-principal" type="button" :disabled="enviando || !texto.trim()" @click="enviar">
        {{ enviando ? 'Enviando…' : 'Enviar' }}
      </button>
    </div>
  </ModalBase>
</template>

<style scoped>
.titulo { margin: 8px 0 4px; font-family: var(--display); font-size: 1.375rem; line-height: 1.15; }
.descricao { margin: 0 0 16px; font-size: 0.75rem; line-height: 1.55; }
.rotulo { display: block; margin: 16px 0 8px; font-size: 0.6875rem; letter-spacing: 0.1em; text-transform: uppercase; }
.campo.area { min-height: 112px; }
.junto { margin: 8px 0 0; font-size: 0.6875rem; line-height: 1.5; overflow-wrap: anywhere; }
</style>
