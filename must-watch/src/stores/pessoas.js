import { defineStore } from 'pinia'
import { ref } from 'vue'
import {
  carregarPessoaFirebase,
  carregarPessoasDesativadasFirebase,
  carregarPessoasFirebase,
  definirPessoaDesativadaFirebase,
  salvarPessoaFirebase,
} from '@/services/firebase'
import { buscarPerfilDubladorWiki } from '@/services/dublagemWiki'

const CAMPOS_WIKI = ['foto', 'biografia', 'nascimento', 'localNascimento', 'falecimento', 'situacao']

/*
 * Complemento local de pessoas (dados que faltam no TMDB, ou pessoas sem TMDB).
 * Cache em memória durante a sessão; "null" também fica guardado para não
 * consultar de novo quem não tem complemento.
 */
export const usePessoasStore = defineStore('pessoas', () => {
  const complementos = ref({}) // id -> { nome?, foto?, biografia?, ... } | null
  const emVoo = new Map()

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
      for (const k of faltam) novos[k] = achados[k] || null
      complementos.value = novos
    } catch (erro) {
      console.warn('[Must Watch] Não foi possível carregar os complementos:', erro)
    }
  }

  async function salvar(id, dados) {
    const k = chave(id)
    if (!k) return false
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
      }
      return ok
    } catch (erro) {
      console.warn('[Must Watch] Não foi possível salvar o complemento da pessoa:', erro)
      return false
    }
  }

  /*
   * Completa pela Dublagem Wiki, sem revisão: só aceita a página cujo título é o nome
   * da pessoa e só preenche campos VAZIOS (nada salvo antes é trocado).
   * Devolve { status: 'completado' | 'nada-novo' | 'sem-pagina', campos?, url? }; lança erro se falhar.
   */
  async function completarPelaWiki(id, nome) {
    const k = chave(id)
    if (!k || !nome) return { status: 'sem-pagina' }
    const perfil = await buscarPerfilDubladorWiki(nome, { exato: true })
    if (!perfil) return { status: 'sem-pagina' }

    const atual = (await carregarPessoaFirebase(k)) || {} // lê do banco: o cache pode estar velho
    const novo = { ...atual }
    const campos = CAMPOS_WIKI.filter((c) => !novo[c] && perfil[c])
    for (const c of campos) novo[c] = perfil[c]
    if (campos.includes('biografia')) novo.origemBiografia = 'wiki'
    const url = perfil.pagina?.url
    if (!campos.length) {
      complementos.value = { ...complementos.value, [k]: Object.keys(atual).length ? atual : null }
      return { status: 'nada-novo', url }
    }
    if (!(await salvar(k, novo))) throw new Error('não foi possível salvar')
    return { status: 'completado', campos, url }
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
