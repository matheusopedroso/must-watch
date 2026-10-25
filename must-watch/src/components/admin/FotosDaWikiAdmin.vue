<script setup>
/*
 * Admin → Sistema → Dados → "Fotos da Dublagem Wiki": copia para o Storage as fotos de pessoas que
 * ainda são link da wiki (utils/fotoDaWiki.js), para não sumirem se a wiki apagar o arquivo ou sair
 * do ar. Cada uma passa pelo mesmo salvar da store de pessoas (que faz a cópia e mantém o crédito).
 * "Procurar" lê só os complementos com foto da wiki; a cópia roda no navegador, 3 por vez.
 */
import { ref } from 'vue'
import { RouterLink } from 'vue-router'
import { carregarPessoasComFotoDaWikiFirebase } from '@/services/firebase/pessoas'
import { usePessoasStore } from '@/stores/pessoas'
import { useUiStore } from '@/stores/ui'
import { emParalelo } from '@/utils/paralelo'
import { ehFotoDaWiki } from '@/utils/fotoDaWiki'
import { rotaPessoa } from '@/utils/rotasPessoa'

const pessoas = usePessoasStore()
const ui = useUiStore()
const pendentes = ref(null) // [{ id, nome?, foto, ... }] | null (ainda não procurou)
const falhas = ref([])
const ocupado = ref('')
const feitos = ref(0)
let parar = false

async function procurar() {
  if (ocupado.value) return
  ocupado.value = 'procurar'
  try {
    pendentes.value = await carregarPessoasComFotoDaWikiFirebase()
    falhas.value = []
  } catch (erro) {
    ui.avisar(erro?.message || 'Não deu para procurar as fotos.', { icone: 'aviso' })
  } finally {
    ocupado.value = ''
  }
}

/* 'ok' = a foto saiu da wiki; origens vai junto para o salvar não remarcar os campos como "manual" */
async function copiar(p) {
  const { id, ...dados } = p
  try {
    const ok = await pessoas.salvar(id, { ...dados, origens: dados.origens || {} })
    return ok && !ehFotoDaWiki(pessoas.fotoDe(id)) ? 'ok' : 'falha'
  } catch {
    return 'falha'
  }
}

const pararCopia = () => { parar = true }

async function copiarTodas() {
  const lista = pendentes.value || []
  if (ocupado.value || !lista.length) return
  ocupado.value = 'copiar'
  feitos.value = 0
  parar = false
  const resultados = await emParalelo(lista, 3, copiar, { aoAvancar: (n) => { feitos.value = n }, parar: () => parar })
  // undefined = não chegou a rodar (Parar): continua pendente, sem contar como falha
  const copiadas = resultados.filter((r) => r === 'ok').length
  falhas.value = lista.filter((_, i) => resultados[i] === 'falha')
  pendentes.value = lista.filter((_, i) => resultados[i] !== 'ok')
  ocupado.value = ''
  ui.avisar(`${copiadas} ${copiadas === 1 ? 'foto copiada' : 'fotos copiadas'}${falhas.value.length ? ` · ${falhas.value.length} com falha` : ''}`)
}
</script>

<template>
  <section class="cartao d-grid gap-sx">
    <h2 class="m-0">Fotos da Dublagem Wiki</h2>
    <p class="texto m-0">
      Copia para o seu Storage as fotos que ainda são link da wiki, para não sumirem se a wiki apagar o arquivo ou sair do ar.
      O crédito "Foto: Dublagem Wiki" continua. As fotos novas já são copiadas ao salvar.
    </p>
    <div class="d-flex flex-wrap align-center gap-sx">
      <button class="btn-secundario pequeno" type="button" :disabled="Boolean(ocupado)" title="Lê só os complementos com foto da wiki" @click="procurar">
        {{ ocupado === 'procurar' ? 'Procurando…' : 'Procurar' }}
      </button>
      <button v-if="pendentes?.length" class="btn-secundario pequeno" type="button" :disabled="Boolean(ocupado)" @click="copiarTodas">
        {{ ocupado === 'copiar' ? `Copiando… ${feitos}/${pendentes.length}` : `Copiar ${pendentes.length === 1 ? 'a foto' : `as ${pendentes.length} fotos`}` }}
      </button>
      <button v-if="ocupado === 'copiar'" class="btn-secundario pequeno" type="button" @click="pararCopia">Parar</button>
    </div>
    <p v-if="pendentes && !pendentes.length" class="vazio-lista">Nenhuma foto da wiki: todas já estão no Storage.</p>
    <template v-if="falhas.length">
      <p class="texto m-0">Não deu para copiar (o link pode ter sido apagado na wiki). Abra a pessoa e troque a foto:</p>
      <ul class="lista-densa">
        <li v-for="p in falhas" :key="p.id">
          <RouterLink :to="rotaPessoa(p.id)" class="link">{{ p.nome || p.id }}</RouterLink>
        </li>
      </ul>
    </template>
  </section>
</template>
