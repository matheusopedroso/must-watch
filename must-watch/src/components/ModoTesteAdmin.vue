<script setup>
/*
 * Admin → painel: liga/desliga o modo de teste neste aparelho (services/modoTeste.js).
 * Ligado, cada documento do Firebase é lido uma vez e as respostas do TMDB ficam
 * congeladas: dá para recarregar e navegar à vontade testando telas sem gastar a cota.
 */
import { onMounted, ref } from 'vue'
import { modoTesteAtivo, definirModoTeste, contarCopias, limparCopias, economia } from '@/services/modoTeste'

const ativo = modoTesteAtivo()
const copias = ref(null)
const ocupado = ref(false)

onMounted(async () => {
  if (ativo) copias.value = await contarCopias()
})

async function alternar() {
  if (ocupado.value) return
  ocupado.value = true
  await definirModoTeste(!ativo) // recarrega a página
}

async function limpar() {
  if (ocupado.value) return
  ocupado.value = true
  await limparCopias()
  window.location.reload()
}
</script>

<template>
  <section class="cartao modo-teste d-grid gap-sx" :class="{ ligado: ativo }">
    <div class="d-flex justify-between align-center gap-default">
      <h2>Modo de teste</h2>
      <span class="selo-estado p-i-sx radius-default">{{ ativo ? 'Ligado' : 'Desligado' }}</span>
    </div>
    <p class="texto">
      Para testar telas sem gastar a cota do Firebase (só neste aparelho). Cada documento é lido uma
      vez e depois vem da cópia guardada aqui; as respostas do TMDB ficam congeladas, então as listas
      e os títulos não mudam entre um teste e outro. O que você grava continua indo para o banco.
      Não use para conferir dublagens novas: elas só aparecem depois de limpar a cópia.
    </p>
    <p v-if="ativo" class="texto">
      {{ copias === null ? '…' : copias.toLocaleString('pt-BR') }} itens guardados ·
      nesta sessão: {{ economia.firestore.toLocaleString('pt-BR') }} leituras do Firebase e
      {{ economia.tmdb.toLocaleString('pt-BR') }} chamadas ao TMDB evitadas.
    </p>
    <div class="d-flex flex-wrap gap-sx">
      <button class="btn-principal" type="button" :disabled="ocupado" @click="alternar">
        {{ ativo ? 'Desligar e apagar a cópia' : 'Ligar modo de teste' }}
      </button>
      <button v-if="ativo" class="btn-secundario" type="button" :disabled="ocupado" @click="limpar">
        Limpar cópia (reler tudo)
      </button>
    </div>
  </section>
</template>

<style scoped>
.modo-teste h2 { margin: 0; }
.modo-teste.ligado { border-color: rgba(var(--gold-rgb), 0.5); }
.selo-estado { color: var(--muted); font-family: var(--ui); font-size: var(--texto-min); font-weight: 800; letter-spacing: 0.12em; line-height: 24px; text-transform: uppercase; background: rgba(var(--cream-rgb), 0.06); }
.ligado .selo-estado { color: var(--sobre-destaque); background: var(--gold); }
</style>
