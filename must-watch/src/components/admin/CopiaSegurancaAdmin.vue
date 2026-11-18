<script setup>
/*
 * Admin → Tema e integrações → "Cópia de segurança": todo domingo às 3h30 (antes da rotina) o
 * servidor guarda o cadastro inteiro no Storage (functions/copiaSeguranca.js), as 8 últimas
 * semanas. Aqui lista e baixa (Storage) e mostra a última tentativa, com o erro se falhou
 * (indices/copiaSeguranca, 1 leitura); "Gerar agora" lê as coleções inteiras (~10 mil leituras).
 */
import EstadoVazio from '@/components/EstadoVazio.vue'
import { ref } from 'vue'
import { gerarCopiaAgora, linkDaCopia, listarCopias, ultimaTentativaCopia } from '@/repositorios/copiaSeguranca'
import { tamanhoDoArquivo, textoDoResumo } from '@/utils/copiaSeguranca'
import { useUiStore } from '@/stores/ui'
import { dataHora as quando } from '@/utils/datas'
import { numero } from '@/utils/numeros'

const ui = useUiStore()
const copias = ref(null)
const tentativa = ref(null) // a última (domingo ou manual): ok, ou o erro
const ocupado = ref('')

async function listar() {
  if (ocupado.value) return
  ocupado.value = 'listar'
  try {
    const [lista, ultima] = await Promise.all([listarCopias(), ultimaTentativaCopia().catch(() => null)])
    copias.value = lista
    tentativa.value = ultima
  } catch (erro) {
    ui.avisar(erro?.message || 'Não deu para listar as cópias.', { icone: 'aviso' })
  } finally {
    ocupado.value = ''
  }
}

async function baixar(arquivo) {
  try {
    const url = await linkDaCopia(arquivo.caminho)
    if (url) window.open(url, '_blank', 'noopener')
  } catch (erro) {
    ui.avisar(erro?.message || 'Não deu para baixar.', { icone: 'aviso' })
  }
}

async function gerar() {
  if (ocupado.value) return
  ocupado.value = 'gerar'
  try {
    const r = await gerarCopiaAgora()
    ui.avisar(`Cópia gerada ✓ (${numero(r.leituras)} leituras)`)
    ocupado.value = ''
    await listar()
  } catch (erro) {
    ui.avisar(erro?.message || 'Não deu para gerar a cópia.', { icone: 'aviso' })
    ocupado.value = ''
    await listar() // mostra o erro anotado
  } finally {
    ocupado.value = ''
  }
}
</script>

<template>
  <section class="cartao d-grid gap-sx">
    <h2 class="m-0">Cópia de segurança</h2>
    <p class="texto m-0">
      Todo domingo às 3h30, antes da rotina, o servidor guarda o cadastro inteiro (dublagens, dubladores, pessoas e estúdios) num arquivo só seu. Ficam as 8
      últimas semanas. O <b>JSON</b> serve para restaurar; a <b>planilha</b> (CSV) tem um vínculo por linha e abre no Excel.
    </p>
    <div class="d-flex flex-wrap gap-sx">
      <button class="btn-secundario pequeno" type="button" :disabled="Boolean(ocupado)" @click="listar">{{ ocupado === 'listar' ? 'Buscando…' : 'Ver cópias' }}</button>
      <button class="btn-secundario pequeno" type="button" :disabled="Boolean(ocupado)" title="Lê as coleções inteiras (~10 mil leituras)" @click="gerar">{{ ocupado === 'gerar' ? 'Gerando…' : 'Gerar agora' }}</button>
    </div>
    <p v-if="tentativa" class="dica m-0" :class="{ 'msg-erro': !tentativa.ok }">
      Última tentativa: {{ quando(tentativa.em) }} ({{ tentativa.origem === 'manual' ? 'Gerar agora' : 'domingo' }}) ·
      <template v-if="tentativa.ok">gravada ✓<template v-if="tentativa.leituras"> · {{ numero(tentativa.leituras) }} leituras</template></template>
      <template v-else>falhou: {{ tentativa.erro }}</template>
    </p>
    <EstadoVazio v-if="copias && !copias.length" compacto><template #texto>Nenhuma cópia ainda: a primeira sai no próximo domingo (ou em "Gerar agora").</template></EstadoVazio>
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
