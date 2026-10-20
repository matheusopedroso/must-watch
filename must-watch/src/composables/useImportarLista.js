/*
 * Importar uma lista (Listas → "Importar lista", components/ModalImportarLista.vue): procura cada
 * pedido no TMDB (IMDb pelo código; o resto pelo nome e ano), 4 ao mesmo tempo, e grava tudo de uma
 * vez no destino — uma lista nova, uma lista sua ou o Quero ver. Só o TMDB é consultado; no banco,
 * é uma gravação (a da lista), como adicionar um título.
 *
 *   const { etapa, progresso, resultado, erro, ocupado, importar, cancelar } = useImportarLista()
 *   importar(pedidos, { tipo: 'nova', nome } | { tipo: 'lista', id } | { tipo: 'quero-ver' })
 */
import { computed, ref } from 'vue'
import { procurarTitulo } from '@/services/tmdb/busca'
import { useContaStore } from '@/stores/conta'
import { useListasStore } from '@/stores/listas'
import { emParalelo } from '@/utils/paralelo'
import { entradaDe } from '@/utils/midia'
import { validarNomeDeLista } from '@/utils/listas'
import { MAX_QUERO_VER } from '@/utils/letterboxd'

const AO_MESMO_TEMPO = 4

export function useImportarLista() {
  const listas = useListasStore()
  const conta = useContaStore()
  const etapa = ref('parado') // parado | procurando | gravando | pronto | erro
  const progresso = ref({ feitos: 0, total: 0 })
  const resultado = ref(null) // { entraram, jaEstavam, naoAchados: [{ nome, ano }], listaId }
  const erro = ref('')
  const ocupado = computed(() => ['procurando', 'gravando'].includes(etapa.value))
  let cancelado = false

  /* o destino ainda serve? (o nome da lista nova e o teto de listas do plano, antes de procurar) */
  function conferirDestino(destino) {
    if (destino?.tipo === 'nova') {
      const r = validarNomeDeLista(destino.nome, listas.listas, { plano: conta.plano })
      return r.erro || ''
    }
    if (destino?.tipo === 'lista' && !listas.listaPorId(destino.id)) return 'Essa lista não existe mais.'
    return ''
  }

  /*
   * A posição ("#1", "#2"…) só vai para uma lista nova: numa lista sua ou no Quero ver, os números
   * de fora se misturariam aos títulos que já estavam lá.
   */
  async function importar(pedidos = [], destino = { tipo: 'nova', nome: '' }) {
    if (ocupado.value || !pedidos.length) return
    const problema = conferirDestino(destino)
    if (problema) { erro.value = problema; etapa.value = 'erro'; return }
    cancelado = false
    erro.value = ''
    resultado.value = null
    etapa.value = 'procurando'
    progresso.value = { feitos: 0, total: pedidos.length }
    try {
      const achados = await emParalelo(pedidos, AO_MESMO_TEMPO, (p) => procurarTitulo(p), {
        aoAvancar: (feitos) => { progresso.value = { feitos, total: pedidos.length } },
        parar: () => cancelado,
      })
      if (cancelado) { etapa.value = 'parado'; return }

      etapa.value = 'gravando'
      const naoAchados = []
      const entradas = []
      const agora = Date.now()
      pedidos.forEach((p, i) => {
        const m = achados[i]
        if (!m) { naoAchados.push({ nome: p.nome || p.imdb, ano: p.ano }); return }
        // a ordem da lista: cada um 1 ms depois do anterior (a lista mostra na ordem em que entrou)
        const posicao = destino.tipo === 'nova' && p.posicao ? { posicao: p.posicao } : {}
        entradas.push({ ...entradaDe(m), adicionado: agora + i, ...posicao })
      })
      const unicas = [...new Map(entradas.map((e) => [e.chave, e])).values()]

      let listaId = null
      let entraram = 0
      if (destino.tipo === 'quero-ver') {
        const vagas = Math.max(0, MAX_QUERO_VER - listas.queroVer.length)
        entraram = listas.adicionarVariosAoQueroVer(unicas.slice(0, vagas))
        listaId = 'quero-ver'
      } else {
        if (destino.tipo === 'nova') {
          const r = listas.criarLista(destino.nome)
          if (r.erro) throw new Error(r.erro)
          listaId = r.lista.id
        } else listaId = destino.id
        entraram = listas.adicionarVariosALista(listaId, unicas)
      }
      resultado.value = { entraram, jaEstavam: unicas.length - entraram, naoAchados, listaId }
      etapa.value = 'pronto'
    } catch (e) {
      erro.value = e?.message || 'Não foi possível importar agora.'
      etapa.value = 'erro'
    }
  }

  const cancelar = () => { cancelado = true }
  const recomecar = () => { etapa.value = 'parado'; resultado.value = null; erro.value = '' }

  return { etapa, progresso, resultado, erro, ocupado, importar, cancelar, recomecar }
}
