<script setup>
/*
 * Uma lista de linhas para editar, cada uma com um ou mais campos, "✕" para tirar e "+ Adicionar".
 *   <ListaEditavel v-model="form.locais" :campos="[{ chave: 't', rotulo: 'Cidade' }, { chave: 'n', rotulo: 'Período', curto: true }]" />
 *   campo: { chave, rotulo (placeholder e leitor de tela), curto?, numerico?, opcoes? [{ valor, rotulo }] (vira select) }
 *   nova: a linha que o "+ Adicionar" cria (cada campo começa vazio; o 1º das opções no select)
 * Devolve sempre uma lista nova (não mexe na que recebeu).
 */
import IconeApp from '@/components/IconeApp.vue'

const props = defineProps({
  modelValue: { type: Array, default: () => [] },
  campos: { type: Array, required: true },
  max: { type: Number, default: 12 },
  rotuloAdicionar: { type: String, default: 'Adicionar' },
})
const emit = defineEmits(['update:modelValue'])

const nova = () => Object.fromEntries(props.campos.map((c) => [c.chave, c.opcoes?.[0]?.valor ?? '']))
const trocar = (i, chave, valor) => emit('update:modelValue', props.modelValue.map((l, n) => (n === i ? { ...l, [chave]: valor } : l)))
const tirar = (i) => emit('update:modelValue', props.modelValue.filter((_, n) => n !== i))
const adicionar = () => emit('update:modelValue', [...props.modelValue, nova()])
</script>

<template>
  <div class="d-grid gap-sx">
    <div v-for="(linha, i) in modelValue" :key="i" class="d-flex align-center gap-sx">
      <template v-for="c in campos" :key="c.chave">
        <select v-if="c.opcoes" class="campo compacto parte curta" :aria-label="c.rotulo" :value="linha[c.chave]" @change="trocar(i, c.chave, $event.target.value)">
          <option v-for="o in c.opcoes" :key="o.valor" :value="o.valor">{{ o.rotulo }}</option>
        </select>
        <input
          v-else
          class="campo compacto parte"
          :class="{ curta: c.curto, ano: c.numerico }"
          type="text"
          :inputmode="c.numerico ? 'numeric' : undefined"
          :maxlength="c.numerico ? 4 : 160"
          :placeholder="c.rotulo"
          :aria-label="c.rotulo"
          :value="linha[c.chave]"
          @input="trocar(i, c.chave, $event.target.value)"
        />
      </template>
      <button class="tirar d-grid radius-full" type="button" :aria-label="`Tirar a linha ${i + 1}`" @click="tirar(i)">
        <IconeApp nome="fechar" class="icon-sx" />
      </button>
    </div>
    <button v-if="modelValue.length < max" class="btn-secundario pequeno adicionar" type="button" @click="adicionar">+ {{ rotuloAdicionar }}</button>
  </div>
</template>

<style scoped>
/* o campo principal ocupa o dobro do curto (nota, período, grupo); o ano, só o que precisa */
.parte { flex: 2 1 0; min-width: 0; }
.parte.curta { flex: 1 1 0; }
.parte.ano { flex: 0 0 96px; }
.tirar {
  flex: 0 0 auto; place-items: center; width: 32px; height: 32px; padding: 0;
  border: 1px solid rgba(var(--cream-rgb), 0.14); background: none; color: var(--muted); cursor: pointer;
}
.tirar:hover { color: var(--erro); border-color: rgba(var(--erro-rgb), 0.5); }
.adicionar { justify-self: start; }
</style>
