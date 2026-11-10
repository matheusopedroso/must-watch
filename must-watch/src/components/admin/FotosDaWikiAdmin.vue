<script setup>
/*
 * Admin → Sistema → Dados → "Imagens da Dublagem Wiki": copia para o Storage as fotos de pessoas e
 * os logos de estúdios que ainda são link da wiki (utils/fotoDaWiki.js), para não sumirem se a
 * wiki apagar o arquivo ou sair do ar.
 *   foto  → o mesmo salvar da store de pessoas (faz a cópia e mantém o crédito)
 *   logo  → a store de estúdios grava só o logo (sem a edição completa, que poderia renomear)
 * "Procurar" lê só os documentos com imagem da wiki; a cópia roda no navegador, 3 por vez.
 */
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { carregarPessoasComFotoDaWiki } from '@/repositorios/pessoas'
import { carregarEstudiosComLogoDaWiki } from '@/repositorios/estudios'
import { usePessoasStore } from '@/stores/pessoas'
import { useEstudiosStore } from '@/stores/estudios'
import { useUiStore } from '@/stores/ui'
import { emParalelo } from '@/utils/paralelo'
import { ehFotoDaWiki } from '@/utils/fotoDaWiki'
import { rotaEstudio, rotaPessoa } from '@/utils/rotasPessoa'
import UsoDoDia from '@/components/admin/UsoDoDia.vue'

const pessoas = usePessoasStore()
const estudios = useEstudiosStore()
const ui = useUiStore()
const pendentes = ref(null) // [{ tipo: 'foto' | 'logo', id, nome, dados }] | null (ainda não procurou)
const falhas = ref([])
const ocupado = ref('')
const feitos = ref(0)
let parar = false

const contagem = computed(() => {
  const lista = pendentes.value || []
  const fotos = lista.filter((p) => p.tipo === 'foto').length
  const logos = lista.length - fotos
  return [fotos && `${fotos} ${fotos === 1 ? 'foto' : 'fotos'}`, logos && `${logos} ${logos === 1 ? 'logo' : 'logos'}`].filter(Boolean).join(' e ')
})

async function procurar() {
  if (ocupado.value) return
  ocupado.value = 'procurar'
  try {
    const [comFoto, comLogo] = await Promise.all([carregarPessoasComFotoDaWiki(), carregarEstudiosComLogoDaWiki()])
    pendentes.value = [
      ...comFoto.map(({ id, ...dados }) => ({ tipo: 'foto', id, nome: dados.nome || id, dados })),
      ...comLogo.map((e) => ({ tipo: 'logo', id: e.id, nome: e.nome, dados: e })),
    ]
    falhas.value = []
  } catch (erro) {
    ui.avisar(erro?.message || 'Não deu para procurar as imagens.', { icone: 'aviso' })
  } finally {
    ocupado.value = ''
  }
}

/* 'ok' = a imagem saiu da wiki. Na foto, origens vai junto para o salvar não remarcar os campos como "manual" */
async function copiar(p) {
  try {
    if (p.tipo === 'logo') return (await estudios.copiarLogoDaWiki(p.dados)) ? 'ok' : 'falha'
    const ok = await pessoas.salvar(p.id, { ...p.dados, origens: p.dados.origens || {} })
    return ok && !ehFotoDaWiki(pessoas.fotoDe(p.id)) ? 'ok' : 'falha'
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
  ui.avisar(`${copiadas} ${copiadas === 1 ? 'imagem copiada' : 'imagens copiadas'}${falhas.value.length ? ` · ${falhas.value.length} com falha` : ''}`)
}

const rotaDe = (p) => (p.tipo === 'logo' ? rotaEstudio(p.id) : rotaPessoa(p.id))
</script>

<template>
  <section class="cartao d-grid gap-sx">
    <h2 class="m-0">Imagens da Dublagem Wiki</h2>
    <p class="texto m-0">
      Copia para o seu Storage as fotos de pessoas e os logos de estúdios que ainda são link da wiki, para não sumirem se a
      wiki apagar o arquivo ou sair do ar. O crédito "Foto: Dublagem Wiki" continua. As imagens novas já são copiadas ao salvar.
    </p>
    <div class="d-flex flex-wrap align-center gap-sx">
      <button class="btn-secundario pequeno" type="button" :disabled="Boolean(ocupado)" title="Lê só os documentos com imagem da wiki" @click="procurar">
        {{ ocupado === 'procurar' ? 'Procurando…' : 'Procurar' }}
      </button>
      <button v-if="pendentes?.length" class="btn-secundario pequeno" type="button" :disabled="Boolean(ocupado)" @click="copiarTodas">
        {{ ocupado === 'copiar' ? `Copiando… ${feitos}/${pendentes.length}` : `Copiar ${contagem}` }}
      </button>
      <button v-if="ocupado === 'copiar'" class="btn-secundario pequeno" type="button" @click="pararCopia">Parar</button>
    </div>
    <UsoDoDia />
    <p v-if="pendentes && !pendentes.length" class="vazio-lista">Nenhuma imagem da wiki: todas já estão no Storage.</p>
    <template v-if="falhas.length">
      <p class="texto m-0">Não deu para copiar (o arquivo pode ter sido apagado na wiki). Abra e troque a imagem:</p>
      <ul class="lista-densa">
        <li v-for="p in falhas" :key="`${p.tipo}:${p.id}`">
          <RouterLink :to="rotaDe(p)" class="link">{{ p.nome }}</RouterLink>
          <small> · {{ p.tipo === 'logo' ? 'logo do estúdio' : 'foto' }}</small>
        </li>
      </ul>
    </template>
  </section>
</template>
