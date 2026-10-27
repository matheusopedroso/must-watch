<script setup>
import { ref, watch } from 'vue'

const props = defineProps({
  aberto: { type: Boolean, default: false },
  titulo: { type: String, default: '' },
  escolherQuando: { type: Boolean, default: false }, // mostra "Assisti hoje / Já tinha visto"
})
// confirmar(nota de 1 a 5 ou null = sem nota, quando: 'hoje' | 'antes')
const emit = defineEmits(['confirmar', 'fechar'])

const escolhida = ref(0)
const destaque = ref(0) // estrela sob o mouse
const quando = ref('hoje')
watch(
  () => props.aberto,
  (v) => {
    if (v) {
      escolhida.value = destaque.value = 0
      quando.value = 'hoje'
    }
  },
)
</script>

<template>
  <Teleport to="body">
    <Transition name="nota">
      <div v-if="aberto" class="fundo" @click.self="emit('fechar')">
        <div class="cartao">
          <div v-if="escolherQuando" class="quando">
            <button :class="{ ativo: quando === 'hoje' }" @click="quando = 'hoje'">
              Assisti hoje
            </button>
            <button :class="{ ativo: quando === 'antes' }" @click="quando = 'antes'">
              Já tinha visto
            </button>
          </div>
          <p class="pergunta">Que nota você dá pra “{{ titulo }}”?</p>
          <div class="estrelas" @mouseleave="destaque = 0">
            <button
              v-for="n in 5"
              :key="n"
              class="estrela"
              :class="{ acesa: n <= (destaque || escolhida) }"
              :aria-label="`${n} estrela${n > 1 ? 's' : ''}`"
              @mouseenter="destaque = n"
              @click="escolhida = n"
            >
              ★
            </button>
          </div>
          <p class="escolha">{{ escolhida ? `${escolhida} de 5 estrelas` : '\u00A0' }}</p>
          <button
            class="confirmar"
            :disabled="!escolhida"
            @click="emit('confirmar', escolhida, quando)"
          >
            Confirmar nota
          </button>
          <button class="pular" @click="emit('confirmar', null, quando)">
            Só marcar, sem nota
          </button>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.fundo {
  position: fixed;
  inset: 0;
  z-index: 300;
  display: flex;
  align-items: center;
  justify-content: center;
padding: 16px;
  background: rgba(10, 7, 4, 0.78);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
}
.cartao {
  width: 100%;
  max-width: 340px;
  background: linear-gradient(180deg, var(--ink-2), var(--ink));
  border: 1px solid rgba(var(--cream-rgb), 0.14);
border-radius: 16px;
padding: 32px 24px;
  text-align: center;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55);
}
.quando {
  display: flex;
gap: 4px;
  background: rgba(var(--cream-rgb), 0.05);
  border-radius: 999px;
padding: 4px;
margin-bottom: 16px;
}
.quando button {
  flex: 1;
  background: none;
  border: 0;
  color: var(--muted);
  font-family: var(--ui);
font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
padding: 8px 8px;
  border-radius: 999px;
  cursor: pointer;
}
.quando button.ativo {
  background: var(--gold);
  color: var(--sobre-destaque);
}
.pergunta {
  font-family: var(--display);
  font-weight: 700;
font-size: 16px;
  line-height: 1.35;
margin: 0 0 24px;
}
.estrelas {
  display: flex;
  justify-content: center;
gap: 8px;
margin-bottom: 16px;
}
.estrela {
  background: none;
  border: 0;
  cursor: pointer;
font-size: 32px;
  line-height: 1;
padding: 4px;
  color: rgba(var(--cream-rgb), 0.18);
  transition: color 0.15s,
    transform 0.15s;
}
.estrela:hover {
  transform: scale(1.12);
}
.estrela.acesa {
  color: var(--gold);
}
.escolha {
font-size: 12px;
  color: var(--gold);
  font-weight: 600;
margin: 0 0 16px;
}
.confirmar {
  display: block;
  width: 100%;
  background: linear-gradient(180deg, var(--gold), var(--gold-escuro));
  border: 0;
  color: var(--sobre-destaque);
  font-family: var(--ui);
  font-weight: 700;
font-size: 12px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
padding: 16px;
  border-radius: 999px;
  cursor: pointer;
margin-bottom: 16px;
}
.confirmar:disabled {
  opacity: 0.32;
  cursor: not-allowed;
}
.pular {
  background: none;
  border: 0;
  color: var(--muted);
  font-family: var(--ui);
font-size: 12px;
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;
}
.nota-enter-active,
.nota-leave-active {
  transition: opacity 0.2s ease;
}
.nota-enter-from,
.nota-leave-to {
  opacity: 0;
}
</style>
