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
          <div v-if="escolherQuando" class="quando" role="group" aria-label="Quando você assistiu">
            <button type="button" :class="{ ativo: quando === 'hoje' }" :aria-pressed="quando === 'hoje'" @click="quando = 'hoje'">
              Assisti hoje
            </button>
            <button type="button" :class="{ ativo: quando === 'antes' }" :aria-pressed="quando === 'antes'" @click="quando = 'antes'">
              Já tinha visto
            </button>
          </div>
          <p class="pergunta">Que nota você dá pra “{{ titulo }}”?</p>
          <div class="estrelas" role="group" aria-label="Nota" @mouseleave="destaque = 0">
            <button
              v-for="n in 5"
              :key="n"
              class="estrela"
              :class="{ acesa: n <= (destaque || escolhida) }"
              type="button"
              :aria-label="`${n} estrela${n > 1 ? 's' : ''}`"
              :aria-pressed="n === escolhida"
              @mouseenter="destaque = n"
              @click="escolhida = n"
            >
              <span aria-hidden="true">★</span>
            </button>
          </div>
          <p class="escolha" aria-live="polite">{{ escolhida ? `${escolhida} de 5 estrelas` : '\u00A0' }}</p>
          <button
            class="btn-principal w-full m-b-default"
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
  background: rgba(var(--veu-rgb), 0.78);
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
font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
padding: 8px 8px;
  border-radius: 999px;
  cursor: pointer;
}
.quando button.ativo {
  background: var(--selecao);
  color: var(--sobre-selecao);
}
.pergunta {
  font-family: var(--display);
  font-weight: 700;
font-size: 1rem;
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
font-size: 2rem;
  line-height: 1;
padding: 4px;
  color: rgba(var(--cream-rgb), 0.4); /* a estrela vazia com contraste 3:1 (WCAG 1.4.11) */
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
font-size: 0.75rem;
  color: var(--gold);
  font-weight: 600;
margin: 0 0 16px;
}
.pular {
  background: none;
  border: 0;
  color: var(--muted);
  font-family: var(--ui);
font-size: 0.75rem;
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
