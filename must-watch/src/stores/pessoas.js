import { defineStore } from 'pinia'
import { ref } from 'vue'
import { carregarPessoaFirebase, carregarPessoasDesativadasFirebase, carregarPessoasFirebase, definirPessoaDesativadaFirebase, salvarPessoaFirebase } from '@/services/firebase/pessoas'
import { cacheDiario } from '@/utils/cacheDiario'
import { MAX_GUARDADOS, ordemDaLista, paraLista, paraMapa, usar } from '@/utils/complementosPessoas'

const CAMPOS_WIKI = ['foto', 'biografia', 'nascimento', 'localNascimento', 'falecimento', 'situacao']

/*
 * Complemento local de pessoas (dados que faltam no TMDB, ou pessoas sem TMDB).
 *
 * Cada pessoa é um documento em `pessoas/`, e o Firestore cobra por documento lido. O cache
 * era só de memória: toda recarga da página, abrir a aba Elenco de um título relia tudo.
 * Agora a sessão continua em memória e o aparelho guarda uma cópia que vale o dia, como os
 * índices do app (utils/cacheDiario.js). "null" também fica guardado — é a resposta mais
 * comum e justamente a que não pode ser perguntada de novo.
 *
 * Quem edita um complemento vê a mudança na hora (a gravação atualiza as duas cópias); os
 * outros aparelhos pegam no dia seguinte, que é a mesma política dos índices.
 */
const copiaNoAparelho = cacheDiario('mustwatch:pessoas-complementos')

export const usePessoasStore = defineStore('pessoas', () => {
  const guardados = copiaNoAparelho.ler()
  const complementos = ref(paraMapa(guardados)) // id -> { nome?, foto?, ... } | null
  const ordem = ordemDaLista(guardados) // ids por uso, para o corte manter os mais recentes
  const emVoo = new Map()

  /* grava a cópia do dia; chamado uma vez por lote, não por pessoa */
  function guardarNoAparelho() {
    copiaNoAparelho.guardar(paraLista(complementos.value, ordem, MAX_GUARDADOS))
  }

  const chave = (id) => (id === null || id === undefined ? '' : String(id))
  const complementoDe = (id) => complementos.value[chave(id)] || null
  const fotoDe = (id) => complementoDe(id)?.foto || null
  // prevalece? o dado local ganha do TMDB quando o campo está em "sobrepor"
  const prevalece = (id, campo) => Boolean(complementoDe(id)?.sobrepor?.includes(campo))
  // foto a exibir: a local se estiver marcada como "Meu", senão a do TMDB, senão a local
  const fotoFinal = (id, fotoTmdb) => {
    const local = fotoDe(id)
    if (local && prevalece(id, 'foto')) return local
    return fotoTmdb || local || null
  }

  async function carregar(id) {
    const k = chave(id)
    if (!k) return null
    if (k in complementos.value) return complementos.value[k]
    if (emVoo.has(k)) return emVoo.get(k)
    const promessa = carregarPessoaFirebase(k)
      .then((dados) => {
        complementos.value = { ...complementos.value, [k]: dados }
        usar(ordem, k)
        guardarNoAparelho()
        return dados
      })
      .catch((erro) => {
        console.warn('[Must Watch] Não foi possível carregar o complemento da pessoa:', erro)
        return null
      })
      .finally(() => emVoo.delete(k))
    emVoo.set(k, promessa)
    return promessa
  }

  // Vários de uma vez (só os que ainda não estão no cache)
  async function carregarVarios(ids = []) {
    const faltam = [...new Set(ids.map(chave).filter((k) => k && !(k in complementos.value)))]
    if (!faltam.length) return
    try {
      const achados = await carregarPessoasFirebase(faltam)
      const novos = { ...complementos.value }
      for (const k of faltam) {
        novos[k] = achados[k] || null
        usar(ordem, k)
      }
      complementos.value = novos
      guardarNoAparelho()
    } catch (erro) {
      console.warn('[Must Watch] Não foi possível carregar os complementos:', erro)
    }
  }

  async function salvar(id, dados) {
    const k = chave(id)
    if (!k) return false
    // o formulário de edição não conhece o crédito da foto: com a mesma foto, ele continua (a licença exige)
    const anterior = complementos.value?.[k]
    if (dados && dados.creditoFoto === undefined && anterior?.creditoFoto && dados.foto === anterior.foto) {
      dados = { ...dados, creditoFoto: anterior.creditoFoto }
    }
    try {
      const ok = await salvarPessoaFirebase(k, dados)
      if (ok) {
        const limpo = {}
        for (const [campo, valor] of Object.entries(dados || {})) {
          if (typeof valor === 'string' && valor.trim()) limpo[campo] = valor.trim()
          else if (Array.isArray(valor) && valor.length) limpo[campo] = [...valor]
          else if (valor === true) limpo[campo] = true // ex.: starTalent
        }
        complementos.value = { ...complementos.value, [k]: Object.keys(limpo).length ? limpo : null }
        usar(ordem, k)
        guardarNoAparelho() // quem editou vê na hora, sem esperar o dia virar
      }
      return ok
    } catch (erro) {
      console.warn('[Must Watch] Não foi possível salvar o complemento da pessoa:', erro)
      return false
    }
  }

  /*
   * Completa pela Dublagem Wiki e, no que continuar vazio, pela Wikipédia/Wikidata (services/wikipedia.js),
   * sem revisão: na wiki, só a página cujo título é o nome da pessoa; no Wikidata, só a pessoa com o
   * mesmo nome e marcada como dubladora. Só preenche campos VAZIOS (nada salvo antes é trocado).
   * Devolve { status: 'completado' | 'nada-novo' | 'sem-pagina', campos?, url? }; lança erro se falhar.
   */
  async function completarPelaWiki(id, nome) {
    const k = chave(id)
    if (!k || !nome) return { status: 'sem-pagina' }
    // sob demanda: o leitor da wiki não entra nas páginas que só leem pessoas
    const { buscarPerfilDubladorWiki } = await import('@/services/dublagemWiki/perfis')
    const perfil = await buscarPerfilDubladorWiki(nome, { exato: true })

    const atual = (await carregarPessoaFirebase(k)) || {} // lê do banco: o cache pode estar velho
    const novo = { ...atual }
    const campos = perfil ? CAMPOS_WIKI.filter((c) => !novo[c] && perfil[c]) : []
    for (const c of campos) novo[c] = perfil[c]
    if (campos.includes('biografia')) novo.origemBiografia = 'wiki'
    const fontes = campos.length ? ['Dublagem Wiki'] : []

    // o que continuou vazio: Wikipédia e Wikidata (foto livre do Commons, biografia, datas e local)
    let daWikipedia = []
    if (CAMPOS_WIKI.some((c) => !novo[c])) {
      try {
        const { buscarPerfilNaWikipedia } = await import('@/services/wikipedia')
        const w = await buscarPerfilNaWikipedia(nome)
        if (w) {
          daWikipedia = CAMPOS_WIKI.filter((c) => !novo[c] && w[c])
          for (const c of daWikipedia) novo[c] = w[c]
          if (daWikipedia.includes('biografia')) novo.origemBiografia = 'wikipedia'
          if (daWikipedia.includes('foto')) novo.creditoFoto = w.creditoFoto || ''
          if (daWikipedia.length) fontes.push('Wikipédia')
        }
      } catch (erro) {
        console.warn('[Must Watch] Wikipédia indisponível agora:', erro?.message || erro)
      }
    }
    if (!perfil && !daWikipedia.length) return { status: 'sem-pagina' }
    campos.push(...daWikipedia)
    const url = perfil?.pagina?.url
    if (!campos.length) {
      complementos.value = { ...complementos.value, [k]: Object.keys(atual).length ? atual : null }
      usar(ordem, k)
      guardarNoAparelho()
      return { status: 'nada-novo', url }
    }
    if (!(await salvar(k, novo))) throw new Error('não foi possível salvar')
    return { status: 'completado', campos, url, fontes }
  }

  /*
   * Grava a biografia (texto próprio) e passa a usá-la no lugar da do TMDB.
   * Lê do banco antes, como em completarPelaWiki, para não sobrescrever outros campos.
   */
  async function salvarBiografia(id, texto) {
    const k = chave(id)
    if (!k || !texto) return false
    const atual = (await carregarPessoaFirebase(k)) || {}
    const sobrepor = [...new Set([...(atual.sobrepor || []), 'biografia'])]
    return salvar(k, { ...atual, biografia: texto, origemBiografia: 'gerada', sobrepor })
  }

  /* Desativadas: somem das buscas de dublador (homônimos, duplicados) */
  const desativadas = ref({}) // id -> { n, em }
  const estaDesativada = (id) => Boolean(chave(id) && desativadas.value[chave(id)])
  async function carregarDesativadas() {
    desativadas.value = { ...(await carregarPessoasDesativadasFirebase()) }
    return desativadas.value
  }
  async function definirDesativada(id, nome, desativada) {
    const k = chave(id)
    if (!k) return false
    const ok = await definirPessoaDesativadaFirebase(k, nome, desativada)
    if (ok) {
      const { [k]: _anterior, ...resto } = desativadas.value
      desativadas.value = desativada ? { ...resto, [k]: { n: nome, em: Date.now() } } : resto
    }
    return ok
  }

  return {
    complementos, complementoDe, fotoDe, fotoFinal, prevalece, carregar, carregarVarios, salvar, completarPelaWiki, salvarBiografia,
    desativadas, estaDesativada, carregarDesativadas, definirDesativada,
  }
})
