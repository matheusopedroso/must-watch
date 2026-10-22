<script setup>
/*
 * Admin → Integrações e testes → "Cópia de segurança": a rotina de domingo guarda o cadastro
 * inteiro no Storage (functions/copiaSeguranca.js), as 8 últimas semanas. Aqui só lista e baixa
 * (Storage, nenhuma leitura do banco); "Gerar agora" lê as coleções inteiras (~10 mil leituras).
 */
import { ref } from 'vue'
import { gerarCopiaAgoraFirebase, linkDaCopiaFirebase, listarCopiasFirebase } from '@/services/firebase/copiaSeguranca'
import { tamanhoDoArquivo, textoDoResumo } from '@/utils/copiaSeguranca'
import { useUiStore } from '@/stores/ui'

const ui = useUiStore()
const copias = ref(null)
const ocupado = ref('')

async function listar() {
  if (ocupado.value) return
  ocupado.value = 'listar'
  try {
    copias.value = await listarCopiasFirebase()
  } catch (erro) {
    ui.avisar(erro?.message || 'Não deu para listar as cópias.', { icone: 'aviso' })
  } finally {
    ocupado.value = ''
  }
}

async function baixar(arquivo) {
  try {
    const url = await linkDaCopiaFirebase(arquivo.caminho)
    if (url) window.open(url, '_blank', 'noopener')
  } catch (erro) {
    ui.avisar(erro?.message || 'Não deu para baixar.', { icone: 'aviso' })
  }
}

async function gerar() {
  if (ocupado.value) return
  ocupado.value = 'gerar'
  try {
    const r = await gerarCopiaAgoraFirebase()
    ui.avisar(`Cópia gerada ✓ (${r.leituras.toLocaleString('pt-BR')} leituras)`)
    ocupado.value = ''
    await listar()
  } catch (erro) {
    ui.avisar(erro?.message || 'Não deu para gerar a cópia.', { icone: 'aviso' })
  } finally {
    ocupado.value = ''
  }
}
</script>

<template>
  <section class="cartao d-grid gap-sx">
    <h2 class="m-0">Cópia de segurança</h2>
    <p class="texto m-0">
      Todo domingo, a rotina guarda o cadastro inteiro (dublagens, dubladores, pessoas e estúdios) num arquivo só seu. Ficam as 8
      últimas semanas. O <b>JSON</b> serve para restaurar; a <b>planilha</b> (CSV) tem um vínculo por linha e abre no Excel.
    </p>
    <div class="d-flex flex-wrap gap-sx">
      <button class="btn-secundario pequeno" type="button" :disabled="Boolean(ocupado)" @click="listar">{{ ocupado === 'listar' ? 'Buscando…' : 'Ver cópias' }}</button>
      <button class="btn-secundario pequeno" type="button" :disabled="Boolean(ocupado)" title="Lê as coleções inteiras (~10 mil leituras)" @click="gerar">{{ ocupado === 'gerar' ? 'Gerando…' : 'Gerar agora' }}</button>
    </div>
    <p v-if="copias && !copias.length" class="vazio-lista">Nenhuma cópia ainda: a primeira sai no próximo domingo (ou em "Gerar agora").</p>
    <ul v-else-if="copias" class="lista-densa">
      <li v-for="c in copias" :key="c.data" class="d-flex flex-wrap align-center gap-sx">
        <span class="d-grid">
          <strong>{{ c.rotulo }}</strong>
          <small>{{ textoDoResumo(c.json?.resumo || c.csv?.resumo) }}</small>
        </span>
        <span class="d-flex gap-sx m-l-auto">
          <button v-if="c.json" class="btn-secundario pequeno" type="button" @click="baixar(c.json)">JSON · {{ tamanhoDoArquivo(c.json.bytes) }}</button>
          <button v-if="c.csv" class="btn-secundario pequeno" type="button" @click="baixar(c.csv)">Planilha · {{ tamanhoDoArquivo(c.csv.bytes) }}</button>
        </span>
      </li>
    </ul>
  </section>
</template>
