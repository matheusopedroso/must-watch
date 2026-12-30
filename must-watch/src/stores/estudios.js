import { defineStore } from 'pinia'
import { computed } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import { useDublagensStore } from '@/stores/dublagens'
import { useContaStore } from '@/stores/conta'
import { carregarEstudios, carregarObrasDoEstudio, salvarEstudio, salvarDadosEstudio, definirEstudioDesativado, definirLogoEstudio, renomearEstudio, transferirDublagensEstudio, limparEstudioFalso } from '@/repositorios/estudios'
import { slugEstudio, limparNomeEstudio, nomesDoEstudio } from '@/utils/nomeEstudio'
import { ehFotoDaWiki } from '@/utils/fotoDaWiki'

export const useEstudiosStore = defineStore('estudios', () => {
  const itens = useLocalStorage('mustwatch:estudios-cache', [])
  // { slugAntigo: [slugAtual, 'Nome antigo'] }: estúdio que mudou de nome ou foi juntado (utils/indiceEstudios.js);
  // guardado junto da lista (ela vem do aparelho por 1 dia)
  const apelidos = useLocalStorage('mustwatch:estudios-apelidos', {})
  // { slugAntigo: '1971–1984' }: o período de cada nome antigo (utils/indiceEstudios.js → épocas)
  const epocas = useLocalStorage('mustwatch:estudios-epocas', {})
  const atualizado = useLocalStorage('mustwatch:estudios-cache-atualizado', 0)
  const TTL = 24 * 60 * 60 * 1000
  let carregando = null

  const ordenados = computed(() =>
    [...itens.value]
      .filter((e) => e?.desativado !== true)
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')))

  async function carregar(forcar = false) {
    if (!forcar && itens.value.length && Date.now() - Number(atualizado.value) < TTL) return itens.value
    if (carregando) return carregando
    carregando = (async () => {
      try {
        const lista = await carregarEstudios()
        itens.value = lista
        // { slugAntigo: [slugAtual, 'Nome antigo'] }: a importação grava o nome atual; a página mostra "antes: …"
        apelidos.value = lista?.apelidos || {}
        epocas.value = lista?.epocas || {}
        atualizado.value = Date.now()
      } catch (erro) {
        console.warn('[Must Watch] Não foi possível carregar os estúdios:', erro)
      } finally {
        carregando = null
      }
      return itens.value
    })()
    return carregando
  }

  function existente(nome) {
    const id = slugEstudio(nome)
    return id ? itens.value.find((e) => e.id === id) || null : null
  }

  async function adicionar(nome) {
    // "Delart/Wan Marc": cadastra cada um e devolve o primeiro (nunca o nome junto)
    const separados = nomesDoEstudio(nome)
    if (separados.length > 1) {
      const feitos = []
      for (const n of separados) feitos.push(await adicionar(n))
      return feitos.find(Boolean) || null
    }
    // editor: o estúdio novo é criado pelo servidor junto com a dublagem (functions/editores.js)
    if (!useContaStore().usuario?.admin) {
      const ja = existente(nome)
      if (ja) return ja
      const id = slugEstudio(nome)
      return id ? { id, nome: limparNomeEstudio(nome) || nome } : null
    }
    // a lista primeiro (1 leitura do índice, guardada 1 dia): sem ela, as ferramentas do painel que não abrem a
    // lista ("Completar com o DubLanet", o lote) regravavam CADA estúdio de CADA obra (1 leitura + 2 gravações)
    await carregar()
    const ja = existente(nome)
    if (ja) return ja
    try {
      const novo = await salvarEstudio(nome)
      if (novo) itens.value = [...itens.value, novo]
      return novo
    } catch (erro) {
      console.warn('[Must Watch] Não foi possível adicionar o estúdio:', erro)
      return null
    }
  }

  // lista de estúdios (cache local) guarda só o essencial; o cadastro completo vem com a página.
  // Os números (obras, vozes) são do índice (a rotina de domingo conta): o cadastro não os tem, então
  // ficam os da entrada que já estava — sem isso, abrir a página de um estúdio com o cadastro mudado
  // apagava o "N títulos" dele na lista /estudios (a Delart, depois de puxar a wiki)
  const resumo = (e, anterior = null) => ({
    id: e.id, nome: e.nome, desativado: e.desativado === true,
    logo: e.logo || '', localizacao: e.localizacao || '', fundacao: e.fundacao || '',
    situacao: e.situacao === 'encerrado' ? 'encerrado' : 'ativo',
    obras: Number(e.obras ?? anterior?.obras) || 0, vozes: Number(e.vozes ?? anterior?.vozes) || 0,
  })
  function atualizarNaLista(estudo, idAnterior = estudo.id) {
    const anterior = itens.value.find((e) => e.id === idAnterior) || itens.value.find((e) => e.id === estudo.id) || null
    itens.value = [...itens.value.filter((e) => e.id !== idAnterior && e.id !== estudo.id), resumo(estudo, anterior)]
  }

  async function carregarObras(id) {
    const resultado = await carregarObrasDoEstudio(id)
    const atual = itens.value.find((e) => e.id === resultado?.estudo?.id)
    if (resultado?.estudo && atual && ['nome', 'logo', 'localizacao', 'fundacao', 'situacao'].some((c) => (atual[c] || '') !== (resultado.estudo[c] || ''))) atualizarNaLista(resultado.estudo)
    return resultado
  }

  /*
   * Logo da Dublagem Wiki vira cópia nossa no Storage (estudios/{slug}.webp) antes de salvar, para
   * não sumir se a wiki apagar o arquivo. Se a cópia falhar, fica o link da wiki (a migração em
   * Admin → Sistema pega depois). → o link a usar.
   */
  async function logoProprio(id, logo) {
    if (!ehFotoDaWiki(logo)) return logo
    try {
      // a store também tem uma ação copiarLogoDaWiki: a do banco entra como copiarLogoNoBanco
      const { copiarLogoDaWiki: copiarLogoNoBanco } = await import('@/repositorios/imagens')
      return (await copiarLogoNoBanco(id, logo)) || logo
    } catch (erro) {
      console.warn('[Must Watch] Não deu para copiar o logo da wiki; fica o link original:', erro?.message || erro)
      return logo
    }
  }

  /* migração (Admin → Sistema): copia e grava só o logo. true = saiu da wiki */
  async function copiarLogoDaWiki(estudio) {
    const logo = await logoProprio(estudio.id, estudio.logo)
    if (logo === estudio.logo) return false
    if (!(await definirLogoEstudio(estudio, logo))) return false
    itens.value = itens.value.map((e) => (e.id === estudio.id ? { ...e, logo } : e))
    return true
  }

  async function salvarEdicao(idAtual, dados) {
    // o arquivo leva o slug do nome salvo (o id muda junto quando o nome muda)
    const slug = slugEstudio(limparNomeEstudio(dados?.nome)) || idAtual
    if (ehFotoDaWiki(dados?.logo)) dados = { ...dados, logo: await logoProprio(slug, dados.logo) }
    const resultado = await salvarDadosEstudio(idAtual, dados)
    if (resultado) atualizarNaLista(resultado, idAtual)
    return resultado
  }

  async function renomear(idAtual, nomeAtual, nomeNovo) {
    const resultado = await renomearEstudio(idAtual, nomeAtual, nomeNovo)
    if (resultado) atualizarNaLista(resultado, idAtual)
    return resultado
  }

  async function transferir(origem, destinoNome, opcoes = {}) {
    const resultado = await transferirDublagensEstudio(origem.id, origem.nome, destinoNome, opcoes)
    if (!resultado) return null
    useDublagensStore().esquecer(resultado.obras) // cache local das obras alteradas
    if (!itens.value.some((e) => e.id === resultado.destino.id)) itens.value = [...itens.value, resumo(resultado.destino)]
    // o "N títulos" da lista já com a transferência (a rotina de domingo recontará certinho:
    // um título que o destino já tinha conta duas vezes até lá)
    const passaram = resultado.obras.length
    itens.value = itens.value.map((e) => {
      if (e.id === resultado.destino.id) return { ...e, obras: (Number(e.obras) || 0) + passaram }
      if (e.id === origem.id) return { ...e, obras: Math.max(0, (Number(e.obras) || 0) - passaram), ...(opcoes.desativarOrigem ? { desativado: true } : {}) }
      return e
    })
    return resultado
  }

  /* "Consertar estúdios": o nome que não é estúdio sai das obras e da lista (acao: 'midia' | 'tirar') */
  async function limparFalso(origem, acao) {
    const resultado = await limparEstudioFalso(origem.id, origem.nome, { acao })
    if (!resultado) return null
    useDublagensStore().esquecer(resultado.obras) // cache local das obras alteradas
    itens.value = itens.value.map((e) => (e.id === origem.id ? { ...e, obras: 0, desativado: true } : e))
    return resultado
  }

  async function definirDesativado(id, nome, desativado) {
    const ok = await definirEstudioDesativado(id, nome, desativado)
    if (!ok) return false
    const idx = itens.value.findIndex((e) => e.id === id)
    if (idx >= 0) {
      const novos = [...itens.value]
      novos[idx] = { ...novos[idx], desativado: Boolean(desativado) }
      itens.value = novos
    }
    return true
  }

  return {
    itens,
    apelidos,
    epocas,
    copiarLogoDaWiki,
    ordenados,
    carregar,
    existente,
    adicionar,
    carregarObras,
    salvarEdicao,
    renomear,
    definirDesativado,
    transferir,
    limparFalso,
  }
})
