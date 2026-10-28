import { defineStore } from 'pinia'
import { computed, shallowRef } from 'vue'
import { listarDubladores, carregarIndiceBuscaDubladores } from '@/repositorios/pessoas'
import { useDublagensStore } from '@/stores/dublagens'

/*
 * Lista de todos os dubladores (tela /dubladores, Busca, nomes da ficha que viram link).
 * Cache de 1 dia no aparelho, igual à de estúdios; "atualizar" força a leitura.
 *
 * São ~8 mil dubladores (~1,4 MB). A lista é um shallowRef de itens que não mudam: antes era um
 * useLocalStorage, que deixava cada um dos 8 mil reativo por dentro (cada leitura passava por um
 * proxy) e regravava 1,4 MB no aparelho a cada troca — a tela de Dubladores travava ao abrir e
 * ao sair. Agora o aparelho só é lido na primeira vez que alguém pede a lista e gravado quando ela
 * chega do banco; quem muda a lista troca o array inteiro (excluir, atualizar…).
 */
const CHAVE = 'mustwatch:dubladores-cache'
const CHAVE_EM = 'mustwatch:dubladores-cache-atualizado'
function lerDoAparelho() {
  try {
    const lista = JSON.parse(localStorage.getItem(CHAVE) || '[]')
    return { lista: Array.isArray(lista) ? lista : [], em: Number(localStorage.getItem(CHAVE_EM)) || 0 }
  } catch {
    return { lista: [], em: 0 }
  }
}
function guardarNoAparelho(lista, em) {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(lista))
    localStorage.setItem(CHAVE_EM, String(em))
  } catch { /* sem espaço ou sem armazenamento: fica só na memória */ }
}

export const useDubladoresStore = defineStore('dubladores', () => {
  const itens = shallowRef([])
  const atualizado = shallowRef(0)
  let lido = false // o aparelho já foi lido nesta sessão
  const TTL = 24 * 60 * 60 * 1000
  let carregando = null
  let falhou = false // nesta sessão: não tenta de novo a cada componente que pede (só com forcar)

  const ordenados = computed(() => [...itens.value].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')))

  async function carregar(forcar = false) {
    if (!lido) {
      lido = true
      const salvo = lerDoAparelho()
      if (!itens.value.length) { itens.value = salvo.lista; atualizado.value = salvo.em }
    }
    if (!forcar && itens.value.length && Date.now() - Number(atualizado.value) < TTL) return itens.value
    if (!forcar && falhou) return itens.value
    if (carregando) return carregando
    carregando = (async () => {
      try {
        // índice pronto (1 leitura); sem ele (ainda não gerado), lê a coleção como antes
        const doIndice = await carregarIndiceBuscaDubladores().catch(() => [])
        itens.value = doIndice.length ? doIndice : await listarDubladores()
        atualizado.value = Date.now()
        guardarNoAparelho(itens.value, atualizado.value)
        falhou = false
      } catch (erro) {
        falhou = true
        console.warn('[Must Watch] Não foi possível carregar os dubladores:', erro)
      } finally {
        carregando = null
      }
      return itens.value
    })()
    return carregando
  }

  // troca a lista inteira e guarda no aparelho (a data da leitura continua a mesma)
  function mudar(lista) {
    itens.value = lista
    guardarNoAparelho(lista, atualizado.value)
  }

  // Admin: tira o dublador de todas as obras e da lista. Devolve { obras } ou null.
  async function excluir(id) {
    const resultado = await useDublagensStore().excluirDublador(id)
    if (resultado) mudar(itens.value.filter((d) => d.id !== String(id)))
    return resultado
  }

  // depois de sincronizar com o TMDB: nome e foto novos no cartão
  function atualizar(id, dados) {
    mudar(itens.value.map((d) => (d.id === String(id) ? { ...d, ...dados } : d)))
  }

  // "Não é dublador": o ator sai da lista; os títulos dele passam para a pessoa do app
  // com o mesmo nome (se ela já estava na lista, a contagem atualiza no próximo "atualizar")
  function trocarPorPessoaDoApp(atorId, destinoId, nome) {
    const ator = itens.value.find((d) => d.id === String(atorId))
    const resto = itens.value.filter((d) => d.id !== String(atorId))
    const jaExiste = resto.some((d) => d.id === destinoId)
    mudar(ator && destinoId && !jaExiste
      ? [...resto, { ...ator, id: destinoId, nome, foto: null }]
      : resto)
  }

  return { itens, ordenados, carregar, excluir, atualizar, trocarPorPessoaDoApp }
})
