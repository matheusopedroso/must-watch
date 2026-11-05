<script setup>
/*
 * Cartão "Stremio e Nuvio" em Configurações → Conectar: o link pessoal do addon de catálogos
 * (functions/addon.js). Com ele, o Quero ver, o Continuar assistindo e as listas aparecem dentro
 * desses apps. Só catálogo: o Must Watch não transmite nada. O que a pessoa abre lá volta como
 * "Terminou de ver?" na Início (components/TerminouFora.vue).
 * Recurso pago ('conectarApps'): sem o plano, o botão abre o modal do plano (ui.pedirPlano).
 */
import { computed, ref, watch } from 'vue'
import CartaoAjuste from '@/components/CartaoAjuste.vue'
import IconeApp from '@/components/IconeApp.vue'
import SeloPlano from '@/components/SeloPlano.vue'
import { usePlano } from '@/composables/usePlano'
import { useUiStore } from '@/stores/ui'
import { desligarAddon, gerarLinkDoAddon, lerLinkDoAddon } from '@/repositorios/addon'
import { copiarTexto } from '@/utils/compartilharLink'

const ui = useUiStore()
const plano = usePlano()
const pode = computed(() => plano.pode('conectarApps'))

const url = ref(null)
const ocupado = ref(false)
const erro = ref('')

// o Stremio instala pelo próprio esquema (stremio://endereço-sem-https); no computador sem o app, o Stremio Web
const linkStremio = computed(() => (url.value ? url.value.replace(/^https:\/\//, 'stremio://') : ''))
const linkStremioWeb = computed(() => (url.value ? `https://web.stremio.com/#/addons?addon=${encodeURIComponent(url.value)}` : ''))

// o plano chega com a conta (pode virar true depois de abrir a tela): lê o link guardado só então
watch(pode, async (liberado) => {
  if (!liberado || url.value) return
  try { url.value = await lerLinkDoAddon() } catch { /* sem conexão: o botão de gerar continua */ }
}, { immediate: true })

async function executar(acao) {
  ocupado.value = true
  erro.value = ''
  try {
    await acao()
  } catch (e) {
    erro.value = e?.message || 'Não deu certo agora. Tente de novo.'
  } finally {
    ocupado.value = false
  }
}

function gerar() {
  if (!pode.value) { ui.pedirPlano('conectarApps'); return }
  return executar(async () => { url.value = await gerarLinkDoAddon() })
}

async function trocar() {
  const ok = await ui.confirmar({
    grupo: 'Stremio e Nuvio',
    titulo: 'Trocar o link?',
    mensagem: 'O link atual para de funcionar. Você vai precisar instalar o novo no Stremio e no Nuvio.',
    confirmar: 'Trocar',
  })
  if (ok) await gerar()
}

async function desconectar() {
  const ok = await ui.confirmar({
    grupo: 'Stremio e Nuvio',
    titulo: 'Desconectar?',
    mensagem: 'Os catálogos do Must Watch somem do Stremio e do Nuvio. Dá para conectar de novo quando quiser.',
    confirmar: 'Desconectar',
    perigo: true,
  })
  if (ok) await executar(async () => { await desligarAddon(); url.value = null })
}

async function copiar() {
  await copiarTexto(url.value)
  ui.avisar('Link copiado')
}
</script>

<template>
  <CartaoAjuste
    titulo="Stremio e Nuvio"
    :selo="url ? 'Conectado' : ''"
    :ligado="Boolean(url)"
    descricao="Seu Quero ver, o Continuar assistindo e as suas listas aparecem como catálogos dentro do Stremio e do Nuvio."
  >
    <template #icone><IconeApp nome="conectar" /></template>
    <template v-if="!url" #acao>
      <button class="btn-secundario pequeno" type="button" :disabled="ocupado" @click="gerar">
        {{ pode ? (ocupado ? 'Gerando…' : 'Gerar meu link') : 'Liberar com o Pro' }}
      </button>
    </template>

    <template v-if="url">
      <div class="aj-acoes">
        <a class="btn-secundario pequeno" :href="linkStremio">Instalar no Stremio</a>
        <button class="btn-secundario pequeno" type="button" @click="copiar">Copiar link</button>
      </div>
      <p class="aj-nota">
        No Nuvio: Configurações → Addons → cole o link. Sem o Stremio instalado, use o
        <a :href="linkStremioWeb" target="_blank" rel="noopener">Stremio Web</a>.
        Quando você abre um filme ou episódio lá, a Início pergunta depois se você terminou.
        O link é só seu: quem tiver ele vê as suas listas.
      </p>
      <div class="aj-info">
        <button class="aj-link" type="button" :disabled="ocupado" @click="trocar">Trocar o link</button>
        <button class="aj-link aj-link-perigo" type="button" :disabled="ocupado" @click="desconectar">Desconectar</button>
      </div>
    </template>
    <p v-else class="aj-nota d-flex align-center flex-wrap gap-sx">
      <SeloPlano v-if="!pode" recurso="conectarApps" />
      Só o catálogo: o Must Watch não transmite nada, só mostra os títulos para você abrir lá.
    </p>
    <p v-if="erro" class="aj-erro" role="alert">{{ erro }}</p>
  </CartaoAjuste>
</template>
