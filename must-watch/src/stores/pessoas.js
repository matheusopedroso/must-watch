import { fotoExibidaDaPessoa } from '@/utils/fotoPessoa'
import { defineStore } from 'pinia'
import { ref } from 'vue'
import { carregarPessoa, carregarPessoasDesativadas, carregarPessoas, definirPessoaDesativada, salvarAmostrasVoz, salvarPessoa } from '@/repositorios/pessoas'
import { cacheDiario } from '@/utils/cacheDiario'
import { ehFotoDaWiki } from '@/utils/fotoDaWiki'
import { tituloDaPaginaWiki } from '@/utils/fontes'
import { MAX_GUARDADOS, ordemDaLista, paraLista, paraMapa, usar } from '@/utils/complementosPessoas'
import { ORIGEM_DA_WIKIPEDIA, origensDepoisDaEdicao } from '@/utils/origemPessoa'
import { juntarPerfilComWiki, mesmoPerfil, vincularFamilia } from '@/utils/perfilDublagem'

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
  // o complemento já foi lido (com ou sem dados)? Antes disso "sem foto" ainda não é certeza
  const resolvido = (id) => !chave(id) || chave(id) in complementos.value
  const fotoDe = (id) => complementoDe(id)?.foto || null
  // prevalece? o dado local ganha do TMDB quando o campo está em "sobrepor"
  const prevalece = (id, campo) => Boolean(complementoDe(id)?.sobrepor?.includes(campo))
  // foto a exibir: a local se estiver marcada como "Meu", senão a do TMDB, senão a local (utils/fotoPessoa.js);
  // sem nenhuma, a do índice de dubladores que já está no aparelho (a tela Dubladores guarda o dia;
  // nenhuma leitura): o cartão não fica com as iniciais enquanto o complemento não chega
  const fotoFinal = (id, fotoTmdb) => fotoExibidaDaPessoa(complementoDe(id), fotoTmdb) || fotoDoIndice(id)
  let indicePorId = null
  function fotoDoIndice(id) {
    const k = chave(id)
    if (!k.startsWith('mw-')) return null
    if (!indicePorId) {
      // a cópia que a tela Dubladores guarda no aparelho (stores/dubladores.js), lida uma vez
      let itens = []
      try { itens = JSON.parse(localStorage.getItem('mustwatch:dubladores-cache') || '[]') } catch { itens = [] }
      indicePorId = new Map((Array.isArray(itens) ? itens : []).filter((x) => x?.id && x.foto).map((x) => [String(x.id), x.foto]))
    }
    return indicePorId.get(k) || null
  }

  async function carregar(id) {
    const k = chave(id)
    if (!k) return null
    if (k in complementos.value) return complementos.value[k]
    if (emVoo.has(k)) return emVoo.get(k)
    const promessa = carregarPessoa(k)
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

  /*
   * Pedido avulso de uma tela (FotoPessoa com pessoa-id): junta os ids do mesmo instante e lê
   * todos num lote só (carregarVarios: 1 consulta a cada 30). Antes, cada tela tinha de lembrar de
   * pedir o complemento; a que esquecia mostrava a foto local só quando outra tela já tinha lido.
   */
  const fila = new Set()
  let agendado = false
  function pedirComplemento(id) {
    const k = chave(id)
    if (!k || k in complementos.value || emVoo.has(k)) return
    fila.add(k)
    if (agendado) return
    agendado = true
    setTimeout(() => {
      agendado = false
      const lote = [...fila]
      fila.clear()
      carregarVarios(lote)
    }, 0)
  }

  // Vários de uma vez (só os que ainda não estão no cache)
  async function carregarVarios(ids = []) {
    const faltam = [...new Set(ids.map(chave).filter((k) => k && !(k in complementos.value)))]
    if (!faltam.length) return
    try {
      const achados = await carregarPessoas(faltam)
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
    // edição no modal (sem origens): o que mudou vira "manual"; o resto mantém (utils/origemPessoa.js)
    if (dados && dados.origens === undefined) {
      const { origensSugeridas, ...resto } = dados
      dados = { ...resto, origens: origensDepoisDaEdicao({ antes: anterior || {}, depois: resto, sugeridas: origensSugeridas || {} }) }
    }
    dados = await comFotoPropria(k, dados)
    try {
      const ok = await salvarPessoa(k, dados)
      if (ok) {
        const limpo = {}
        for (const [campo, valor] of Object.entries(dados || {})) {
          if (typeof valor === 'string' && valor.trim()) limpo[campo] = valor.trim()
          else if (Array.isArray(valor) && valor.length) limpo[campo] = [...valor]
          else if (valor === true) limpo[campo] = true // ex.: starTalent
          else if (valor && typeof valor === 'object' && Object.keys(valor).length) limpo[campo] = { ...valor } // links, origens
        }
        // quem salvou sem o código do Wikidata e os links (o modal) não os apaga: continuam na cópia
        // nem as amostras de voz, que são gravadas à parte (salvarAmostras)
        // nem o perfil profissional (quem manda é completarPelaWiki)
        for (const campo of ['wikidata', 'links', 'amostras', 'perfilDublagem']) if (!(campo in dados) && anterior?.[campo]) limpo[campo] = anterior[campo]
        if ('perfilDublagem' in dados && !limpo.perfilDublagem) delete limpo.perfilDublagem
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
   * Foto da Dublagem Wiki vira cópia nossa no Storage antes de salvar (utils/fotoDaWiki.js), com a
   * origem 'wiki' para o crédito continuar. Se a cópia falhar, salva com o link da wiki mesmo.
   */
  async function comFotoPropria(k, dados) {
    if (!ehFotoDaWiki(dados?.foto)) return dados
    try {
      const { copiarFotoDaWiki } = await import('@/repositorios/imagens')
      const foto = await copiarFotoDaWiki(k, dados.foto)
      if (!foto) return dados
      return { ...dados, foto, origens: { ...(dados.origens || {}), foto: 'wiki' } }
    } catch (erro) {
      console.warn('[Must Watch] Não deu para copiar a foto da wiki; fica o link original:', erro?.message || erro)
      return dados
    }
  }

  /* a família da wiki com o id de quem já é dublador no app (a lista de dubladores tem cache de 1 dia) */
  async function perfilComFamilia(perfil) {
    if (!perfil?.familia?.length) return perfil || null
    try {
      const { useDubladoresStore } = await import('@/stores/dubladores')
      return vincularFamilia(perfil, await useDubladoresStore().carregar())
    } catch {
      return perfil
    }
  }

  /*
   * Completa pela Dublagem Wiki e, no que continuar vazio, pela Wikipédia/Wikidata (services/wikipedia.js),
   * sem revisão: na wiki, só a página cujo título é o nome da pessoa; no Wikidata, só a pessoa com o
   * mesmo nome e marcada como dubladora. Só preenche campos VAZIOS (nada salvo antes é trocado) —
   * menos o perfil profissional (perfilDublagem), que acompanha a página da wiki (fora os campos editados).
   * A página: a do link colado pelo admin (`pagina`, o título) ou a já ligada ao perfil profissional
   * (a fonte salva); sem nenhuma, a procura pelo nome. Assim quem tem nome diferente na wiki é achado
   * uma vez pelo link e daí em diante, também em lote.
   * Devolve { status: 'completado' | 'nada-novo' | 'sem-pagina' | 'pagina-sem-perfil', campos?, url? };
   * 'pagina-sem-perfil': o link colado não é de uma página de dublador. Lança erro se falhar.
   */
  async function completarPelaWiki(id, nome, { pagina = '' } = {}) {
    const k = chave(id)
    if (!k || (!nome && !pagina)) return { status: 'sem-pagina' }
    const atual = (await carregarPessoa(k)) || {} // lê do banco: o cache pode estar velho
    // sob demanda: o leitor da wiki não entra nas páginas que só leem pessoas
    const { buscarPerfilDubladorWiki } = await import('@/services/dublagemWiki/perfis')
    let perfil = null
    if (pagina) {
      try {
        perfil = await buscarPerfilDubladorWiki(nome, { pagina })
      } catch (erro) {
        if (!/doesn.t exist|missingtitle|n[aã]o existe/i.test(erro?.message || '')) throw erro
      }
      if (!perfil) return { status: 'pagina-sem-perfil' }
    } else if (tituloDaPaginaWiki(atual.perfilDublagem?.fonte)) {
      // a página pode ter saído da wiki: aí vale a procura pelo nome
      perfil = await buscarPerfilDubladorWiki(nome, { pagina: tituloDaPaginaWiki(atual.perfilDublagem.fonte) }).catch(() => null)
    }
    if (!perfil && nome) perfil = await buscarPerfilDubladorWiki(nome, { exato: true })

    const novo = { ...atual }
    // de onde veio cada campo (utils/origemPessoa.js): o que já estava mantém a origem
    const origens = { ...(atual.origens || {}) }
    const campos = perfil ? CAMPOS_WIKI.filter((c) => !novo[c] && perfil[c]) : []
    for (const c of campos) { novo[c] = perfil[c]; origens[c] = 'wiki' }
    if (campos.includes('biografia')) novo.origemBiografia = 'wiki'
    const fontes = campos.length ? ['Dublagem Wiki'] : []

    // o que continuou vazio: Wikipédia e Wikidata (foto livre do Commons, biografia, datas e local).
    // Sem o código do Wikidata guardado, consulta mesmo com tudo preenchido: é ele que traz os
    // links da página e avisa de falecimento (functions/falecimentos.js). Quem tem TMDB é achado
    // pelo código do TMDB, sem confundir homônimos.
    let daWikipedia = []
    let wikidataNovo = false
    if (CAMPOS_WIKI.some((c) => !novo[c]) || !atual.wikidata) {
      try {
        const { buscarPerfilNaWikipedia } = await import('@/services/wikipedia')
        const w = await buscarPerfilNaWikipedia(nome, { tmdbId: /^\d+$/.test(k) ? k : null })
        if (w) {
          daWikipedia = CAMPOS_WIKI.filter((c) => !novo[c] && w[c])
          for (const c of daWikipedia) { novo[c] = w[c]; origens[c] = ORIGEM_DA_WIKIPEDIA[c] }
          if (daWikipedia.includes('biografia')) novo.origemBiografia = 'wikipedia'
          if (daWikipedia.includes('foto')) novo.creditoFoto = w.creditoFoto || ''
          if (daWikipedia.length) fontes.push('Wikipédia')
          if (w.wikidata && w.wikidata !== atual.wikidata) {
            novo.wikidata = w.wikidata
            novo.links = w.links || {}
            wikidataNovo = true
            if (!fontes.includes('Wikipédia')) fontes.push('Wikidata')
          }
        }
      } catch (erro) {
        console.warn('[Must Watch] Wikipédia indisponível agora:', erro?.message || erro)
      }
    }
    if (!perfil && !daWikipedia.length && !wikidataNovo) return { status: 'sem-pagina' }
    campos.push(...daWikipedia)
    if (wikidataNovo) campos.push('wikidata')
    // o perfil profissional acompanha a wiki, menos os campos que o admin editou (trava por campo)
    const daWiki = await perfilComFamilia(perfil?.perfilDublagem)
    const perfilDublagem = daWiki ? juntarPerfilComWiki(atual.perfilDublagem, daWiki) : null
    if (perfilDublagem && !mesmoPerfil(perfilDublagem, atual.perfilDublagem)) {
      novo.perfilDublagem = perfilDublagem
      campos.push('perfilDublagem')
      if (!fontes.includes('Dublagem Wiki')) fontes.unshift('Dublagem Wiki')
    }
    novo.origens = origens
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
   * O perfil profissional editado pelo admin (components/pessoa/FormPerfilDublagem.vue): os campos
   * mudados já vêm travados (utils/perfilDublagem.js → perfilDoFormulario). Lê do banco antes, como
   * em completarPelaWiki, para não sobrescrever outros campos; a família ganha o id de quem é do app.
   */
  async function salvarPerfilDublagem(id, perfil) {
    const k = chave(id)
    if (!k) return false
    const atual = (await carregarPessoa(k)) || {}
    return salvar(k, { ...atual, origens: atual.origens || {}, perfilDublagem: (await perfilComFamilia(perfil)) || null })
  }

  /*
   * Grava a biografia (texto próprio) e passa a usá-la no lugar da do TMDB.
   * Lê do banco antes, como em completarPelaWiki, para não sobrescrever outros campos.
   */
  async function salvarBiografia(id, texto) {
    const k = chave(id)
    if (!k || !texto) return false
    const atual = (await carregarPessoa(k)) || {}
    const sobrepor = [...new Set([...(atual.sobrepor || []), 'biografia'])]
    return salvar(k, { ...atual, biografia: texto, origemBiografia: 'gerada', sobrepor, origens: { ...(atual.origens || {}), biografia: 'gerada' } })
  }

  /*
   * A foto enviada pelo admin fora do modal de edição (o aviso "sem foto" dos dubladores da obra:
   * components/titulo/AlertaFotosDubladores.vue). Lê do banco antes, como em salvarBiografia, para
   * não sobrescrever outros campos; a foto passa a valer (sobrepor) e a origem vira "manual".
   */
  async function salvarFoto(id, url) {
    const k = chave(id)
    if (!k || !url) return false
    const atual = (await carregarPessoa(k)) || {}
    const sobrepor = [...new Set([...(atual.sobrepor || []), 'foto'])]
    const { creditoFoto: _credito, ...resto } = atual
    return salvar(k, { ...resto, foto: url, creditoFoto: '', sobrepor, origens: { ...(atual.origens || {}), foto: 'manual' } })
  }

  /* Desativadas: somem das buscas de dublador (homônimos, duplicados) */
  const desativadas = ref({}) // id -> { n, em }
  const estaDesativada = (id) => Boolean(chave(id) && desativadas.value[chave(id)])
  async function carregarDesativadas() {
    desativadas.value = { ...(await carregarPessoasDesativadas()) }
    return desativadas.value
  }
  async function definirDesativada(id, nome, desativada) {
    const k = chave(id)
    if (!k) return false
    const ok = await definirPessoaDesativada(k, nome, desativada)
    if (ok) {
      const { [k]: _anterior, ...resto } = desativadas.value
      desativadas.value = desativada ? { ...resto, [k]: { n: nome, em: Date.now() } } : resto
    }
    return ok
  }

  /*
   * Amostras de voz (página do dublador → Ouvir): grava pelo servidor (admin e editor) e atualiza a
   * cópia do aparelho na hora. Erro (sem permissão, editor tirando amostra…) vai para quem chamou.
   */
  async function salvarAmostras(id, amostras) {
    const k = chave(id)
    if (!k) return []
    const gravadas = await salvarAmostrasVoz(k, amostras)
    const atual = { ...(complementos.value?.[k] || {}) }
    if (gravadas.length) atual.amostras = gravadas
    else delete atual.amostras
    complementos.value = { ...complementos.value, [k]: Object.keys(atual).length ? atual : null }
    usar(ordem, k)
    guardarNoAparelho()
    return gravadas
  }

  return { resolvido, pedirComplemento,
    complementos, complementoDe, fotoDe, fotoFinal, prevalece, carregar, carregarVarios, salvar, salvarAmostras, completarPelaWiki, salvarPerfilDublagem, salvarBiografia, salvarFoto,
    desativadas, estaDesativada, carregarDesativadas, definirDesativada,
  }
})
