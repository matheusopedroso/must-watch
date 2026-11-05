<script setup>
/*
 * Admin → Sistema → Tema e integrações → "Tema do app" (no topo): os temas do momento (Halloween, Natal, Oscar) ligam e desligam
 * sozinhos pelo calendário (utils/temas.js). Aqui dá para adiantar, estender ou desligar:
 *   Automático   o calendário manda
 *   Ligar        um tema até o dia escolhido (depois, volta o calendário)
 *   Desligar     nenhum tema até o dia escolhido
 * Grava em indices/tema (1 gravação); os aparelhos pegam em até 6 h (stores/tema.js). A pessoa
 * ainda pode desligar os temas em Perfil → Aparência.
 */
import { computed, onMounted, ref } from 'vue'
import { useTemaStore } from '@/stores/tema'
import { useUiStore } from '@/stores/ui'
import { TEMAS, resumoDoTema } from '@/utils/temas'
import { chaveDoDia } from '@/utils/datas'
import CampoData from '@/components/campos/CampoData.vue'
import CampoSelect from '@/components/campos/CampoSelect.vue'

const tema = useTemaStore()
const ui = useUiStore()
const modo = ref('auto')
const escolhido = ref(TEMAS[0].id)
const ate = ref('')
const salvando = ref(false)

const resumo = computed(() => resumoDoTema(Date.now(), tema.ajuste))
const hoje = chaveDoDia()

function preencher() {
  const a = tema.ajuste
  modo.value = ['forcar', 'desligado'].includes(a?.modo) ? a.modo : 'auto'
  escolhido.value = a?.tema || TEMAS[0].id
  ate.value = a?.ate || ''
}
onMounted(async () => {
  await tema.carregar({ forcar: true })
  preencher()
})

async function salvar() {
  if (salvando.value) return
  if (modo.value !== 'auto' && !ate.value) { ui.avisar('Escolha até que dia vale.', { icone: 'aviso' }); return }
  salvando.value = true
  try {
    await tema.salvar({ modo: modo.value, tema: escolhido.value, ate: ate.value })
    ui.avisar('Tema do app salvo ✓ (os aparelhos pegam em até 6 h)')
  } catch (erro) {
    ui.avisar(erro?.message || 'Não deu para salvar o tema.', { icone: 'aviso' })
  } finally {
    salvando.value = false
  }
}
</script>

<template>
  <section class="cartao d-grid gap-sx">
    <h2 class="m-0">Tema do app</h2>
    <p class="texto m-0">
      O Halloween (20/10 a 02/11), o Natal (01 a 25/12) e o Oscar (dos indicados ao dia seguinte à cerimônia) entram e saem
      sozinhos, trocando a cor e o clima do app. Aqui dá para adiantar, estender ou desligar.
    </p>
    <p class="agora m-0"><strong>Agora:</strong> {{ resumo }}</p>

    <div class="segmentos" role="radiogroup" aria-label="Como o tema vale">
      <button v-for="m in [{ id: 'auto', rotulo: 'Automático' }, { id: 'forcar', rotulo: 'Ligar um tema' }, { id: 'desligado', rotulo: 'Desligar' }]"
        :key="m.id" type="button" class="segmento" :class="{ ativa: modo === m.id }" role="radio" :aria-checked="modo === m.id" @click="modo = m.id">
        {{ m.rotulo }}
      </button>
    </div>

    <div v-if="modo !== 'auto'" class="d-flex flex-wrap align-end gap-sx">
      <label v-if="modo === 'forcar'" class="d-grid gap-sx">
        <span class="rotulo">Tema</span>
        <CampoSelect v-model="escolhido" rotulo="Tema" :opcoes="TEMAS" chave-valor="id" chave-rotulo="nome" />
      </label>
      <div class="d-grid gap-sx">
        <span class="rotulo">Até (inclusive)</span>
        <CampoData v-model="ate" :min="hoje" rotulo="Até (inclusive)" />
      </div>
    </div>

    <div>
      <button class="btn-secundario pequeno" type="button" :disabled="salvando" @click="salvar">{{ salvando ? 'Salvando…' : 'Salvar' }}</button>
    </div>
  </section>
</template>

<style scoped>
.agora { color: var(--cream); font-size: 0.8125rem; }
.rotulo { color: var(--muted); font-size: var(--texto-min); font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; }
.campo { min-width: 180px; padding: 8px 16px; }
</style>
