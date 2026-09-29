import { defineStore } from 'pinia'
import { ref } from 'vue'
import { carregarPessoaFirebase, carregarPessoasFirebase, salvarPessoaFirebase } from '@/services/firebase'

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
        }
        complementos.value = { ...complementos.value, [k]: Object.keys(limpo).length ? limpo : null }
      }
      return ok
    } catch (erro) {
      console.warn('[Must Watch] Não foi possível salvar o complemento da pessoa:', erro)
      return false
    }
  }

  return { complementos, complementoDe, fotoDe, fotoFinal, prevalece, carregar, carregarVarios, salvar }
})
