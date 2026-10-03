<script setup>
/*
 * Pedido de remoção ou correção na página de uma pessoa (foto, dados, outro).
 * Aberto a qualquer visitante; vai para Painel → Remoções.
 */
import { ref, watch } from 'vue'
import ModalBase from '@/components/ModalBase.vue'
import { criarPedidoRemocaoFirebase } from '@/services/firebase'

const props = defineProps({
  aberto: { type: Boolean, default: false },
  pessoa: { type: Object, default: null }, // { id, nome }
})
const emit = defineEmits(['enviado', 'fechar'])

const TIPOS = [
  { id: 'foto', rotulo: 'Foto' },
  { id: 'dados', rotulo: 'Dados ou trabalhos' },
  { id: 'outro', rotulo: 'Outro' },
]
const tipo = ref('foto')
const motivo = ref('')
const contato = ref('')
const enviando = ref(false)
const erro = ref('')

watch(() => props.aberto, (aberto) => {
  if (!aberto) return
  tipo.value = 'foto'
  motivo.value = ''
  contato.value = ''
  erro.value = ''
})

async function enviar() {
  if (enviando.value || !motivo.value.trim()) return
  enviando.value = true
  erro.value = ''
  try {
    const ok = await criarPedidoRemocaoFirebase({
      tipo: tipo.value,
      pessoa: { id: String(props.pessoa?.id || ''), nome: props.pessoa?.nome || '' },
      motivo: motivo.value,
      contato: contato.value,
    })
    if (!ok) throw new Error('sem conexão')
    emit('enviado')
  } catch (e) {
    erro.value = `Não foi possível enviar agora (${e?.message || e}).`
  } finally {
    enviando.value = false
  }
}
</script>

<template>
  <ModalBase :aberto="aberto" :camada="300" rotulo="Solicitar remoção ou correção" @fechar="emit('fechar')">
    <h2 class="titulo">Solicitar remoção ou correção</h2>
    <p class="descricao">
      Sobre <b>{{ pessoa?.nome }}</b>. Se você é a pessoa, o autor da foto ou o responsável pelo conteúdo,
      descreva o pedido. Ele é analisado e atendido o quanto antes.
    </p>

    <div class="tipos" role="radiogroup" aria-label="O que precisa mudar">
      <button
        v-for="t in TIPOS"
        :key="t.id"
        class="chip"
        :class="{ ativo: tipo === t.id }"
        type="button"
        role="radio"
        :aria-checked="tipo === t.id"
        @click="tipo = t.id"
      >{{ t.rotulo }}</button>
    </div>

    <label class="rotulo" for="motivo-remocao">O que precisa ser removido ou corrigido?</label>
    <textarea
      id="motivo-remocao"
      v-model="motivo"
      class="campo area"
      rows="4"
      maxlength="2000"
      placeholder="Ex.: sou o autor da foto e não autorizei o uso; o trabalho em tal título não é meu…"
    ></textarea>

    <label class="rotulo" for="contato-remocao">Contato para retorno <small>(opcional: e-mail ou rede social)</small></label>
    <input id="contato-remocao" v-model="contato" class="campo" type="text" maxlength="200" autocomplete="email" />

    <p v-if="erro" class="erro">{{ erro }}</p>

    <div class="acoes">
      <button class="btn muted radius-md medium" type="button" :disabled="enviando" @click="emit('fechar')">Cancelar</button>
      <button class="btn primary radius-md medium" type="button" :disabled="enviando || !motivo.trim()" @click="enviar">
        {{ enviando ? 'Enviando…' : 'Enviar pedido' }}
      </button>
    </div>
  </ModalBase>
</template>

<style scoped>
.titulo { margin: 8px 0 4px; font-family: var(--display); font-size: 22px; line-height: 1.15; text-align: center; }
.descricao { margin: 0 0 16px; color: var(--muted); font-size: 12px; text-align: center; line-height: 1.55; }
.descricao b { color: var(--cream); }
.tipos { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; margin-bottom: 6px; }
.chip {
  padding: 7px 14px; border-radius: 999px; cursor: pointer; border: 1px solid rgba(244, 237, 224, 0.14);
  background: none; color: var(--muted); font-family: var(--ui); font-size: 12px; font-weight: 700;
}
.chip.ativo { border-color: var(--gold); background: var(--gold); color: #231803; }
.rotulo { display: block; margin: 14px 0 6px; color: var(--muted); font-size: 11px; letter-spacing: 0.1em; text-transform: uppercase; }
.rotulo small { text-transform: none; letter-spacing: 0; }
.campo {
  width: 100%; box-sizing: border-box; min-height: 42px; padding: 11px 14px; border: 1px solid rgba(244, 237, 224, 0.14);
  border-radius: 12px; background: rgba(244, 237, 224, 0.05); color: var(--cream); font: inherit; outline: none;
}
.campo:focus { border-color: var(--gold); }
.campo.area { resize: vertical; min-height: 96px; }
.erro { font-size: 12px; color: #d98a78; margin: 12px 4px 0; }
.acoes { display: flex; justify-content: flex-end; gap: 8px; margin-top: 18px; }
</style>
