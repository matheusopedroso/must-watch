/*
 * Importar o histórico do Letterboxd (cartão em Perfil → Conta): lê o ZIP exportado (ou os
 * CSVs soltos), procura cada filme no TMDB e grava no histórico de uma vez.
 *   - filme novo: entra como "já tinha visto", com a nota e a data do Letterboxd
 *   - filme que já estava: só ganha a nota (ou a data) que faltava; a nota dada no app fica
 *   - watchlist: vai para o Quero ver (menos o que você já viu ou já está lá)
 *   - não achado no TMDB: aparece numa lista no fim, para conferir
 * As regras ficam em utils/letterboxd.js; o ZIP, em utils/zip.js.
 *
 *   const { etapa, progresso, resultado, erro, importar, cancelar } = useImportarLetterboxd()
 */
import { computed, ref } from 'vue'
import { procurarFilme } from '@/services/tmdb/busca'
import { useHistoricoStore } from '@/stores/historico'
import { useListasStore } from '@/stores/listas'
import { lerZip, zipSuportado } from '@/utils/zip'
import { emParalelo } from '@/utils/paralelo'
import {
  MAX_QUERO_VER, completarExistente, csvQueInteressa, entradaQueroVer, filmesDoLetterboxd, itemImportado,
  separarCsvs, watchlistDoLetterboxd,
} from '@/utils/letterboxd'

const AO_MESMO_TEMPO = 4 // buscas no TMDB em paralelo (o resto do app continua respondendo)

export function useImportarLetterboxd() {
  const historico = useHistoricoStore()
  const listas = useListasStore()

  const etapa = ref('parado') // parado | lendo | procurando | gravando | pronto | erro
  const progresso = ref({ feitos: 0, total: 0 })
  const resultado = ref(null) // { novos, completados, jaTinha, queroVer, semVaga, naoAchados: [{ nome, ano }] }
  const erro = ref('')
  const ocupado = computed(() => ['lendo', 'procurando', 'gravando'].includes(etapa.value))
  let cancelado = false

  /* os arquivos escolhidos → Map(nome → texto do CSV) */
  async function lerArquivos(arquivos) {
    const textos = new Map()
    for (const arquivo of arquivos) {
      if (/\.zip$/i.test(arquivo.name)) {
        if (!zipSuportado()) throw new Error('Este navegador não abre ZIP. Descompacte e envie os arquivos .csv.')
        for (const [nome, texto] of await lerZip(await arquivo.arrayBuffer(), csvQueInteressa)) textos.set(nome, texto)
      } else if (/\.csv$/i.test(arquivo.name)) {
        textos.set(arquivo.name, await arquivo.text())
      }
    }
    return textos
  }

  /* os filmes achados → o que gravar e o resumo */
  function separar(filmes, achados) {
    const existentes = new Map(historico.itens.map((i) => [i.chave, i]))
    const gravar = new Map() // chave → item (dois nomes do Letterboxd podem dar no mesmo filme)
    const resumo = { novos: 0, completados: 0, jaTinha: 0, queroVer: 0, semVaga: 0, naoAchados: [] }
    const agora = Date.now()
    filmes.forEach((filme, i) => {
      const midia = achados[i]
      if (!midia) { resumo.naoAchados.push({ nome: filme.nome, ano: filme.ano }); return }
      if (gravar.has(midia.chave)) return
      const existente = existentes.get(midia.chave)
      if (!existente) {
        gravar.set(midia.chave, itemImportado(filme, midia, agora))
        resumo.novos += 1
        return
      }
      const completo = completarExistente(existente, filme, agora)
      if (completo) { gravar.set(midia.chave, completo); resumo.completados += 1 } else resumo.jaTinha += 1
    })
    return { itens: [...gravar.values()], resumo }
  }

  /*
   * A watchlist → as entradas do Quero ver: sem o que já foi visto (no histórico ou nesta
   * importação), sem o que já está lá, até o teto do documento (MAX_QUERO_VER).
   */
  function paraQueroVer(desejados, achados, vistosAgora, resumo) {
    const visto = (chave) => historico.jaAssistiu(chave) || vistosAgora.has(chave)
    const agora = Date.now()
    const entradas = new Map()
    desejados.forEach((filme, i) => {
      const midia = achados[i]
      if (!midia) { resumo.naoAchados.push({ nome: filme.nome, ano: filme.ano }); return }
      if (visto(midia.chave) || listas.estaEmQueroVer(midia.chave) || entradas.has(midia.chave)) return
      entradas.set(midia.chave, entradaQueroVer(filme, midia, agora))
    })
    const vagas = Math.max(0, MAX_QUERO_VER - listas.queroVer.length)
    const lista = [...entradas.values()]
    resumo.semVaga = Math.max(0, lista.length - vagas)
    return lista.slice(0, vagas)
  }

  async function importar(arquivos) {
    if (ocupado.value || !arquivos?.length) return
    cancelado = false
    erro.value = ''
    resultado.value = null
    etapa.value = 'lendo'
    try {
      const partes = separarCsvs(await lerArquivos([...arquivos]))
      const filmes = filmesDoLetterboxd(partes)
      const desejados = watchlistDoLetterboxd(partes.watchlist, filmes)
      if (!filmes.length && !desejados.length) {
        throw new Error('Não achei filmes nesse arquivo. Envie o ZIP exportado do Letterboxd (ou o watched.csv).')
      }

      // vistos e watchlist numa busca só (uma barra de progresso)
      const todos = [...filmes, ...desejados]
      etapa.value = 'procurando'
      progresso.value = { feitos: 0, total: todos.length }
      const achados = await emParalelo(todos, AO_MESMO_TEMPO, (f) => procurarFilme(f.nome, f.ano), {
        aoAvancar: (feitos) => { progresso.value = { feitos, total: todos.length } },
        parar: () => cancelado,
      })
      if (cancelado) { etapa.value = 'parado'; return }

      etapa.value = 'gravando'
      const { itens, resumo } = separar(filmes, achados.slice(0, filmes.length))
      const queroVer = paraQueroVer(desejados, achados.slice(filmes.length), new Set(itens.map((i) => i.chave)), resumo)
      resumo.queroVer = listas.adicionarVariosAoQueroVer(queroVer)
      await historico.importarItens(itens)
      resultado.value = resumo
      etapa.value = 'pronto'
    } catch (e) {
      erro.value = e?.message || 'Não foi possível importar agora.'
      etapa.value = 'erro'
    }
  }

  /* para de procurar (nada é gravado) */
  function cancelar() {
    cancelado = true
  }

  return { etapa, progresso, resultado, erro, ocupado, importar, cancelar }
}
