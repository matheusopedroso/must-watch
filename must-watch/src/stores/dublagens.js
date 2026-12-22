import { imagemDoPapel, separarPapel } from '@/utils/papelDublador'
import { defineStore } from 'pinia'
import { watch } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import { limparTemporadas } from '@/utils/temporadas'
import { normalizarFicha } from '@/utils/fichaDublagem'
import { completudeMudou } from '@/utils/completudeDublagem'
import { limparVersoesDoDublador } from '@/utils/versoesDublagem'
import { origemValida } from '@/utils/origemDublagem'
import { ehIdDePersonagem, ehIdLocal, idDaPessoa, idLocalDe, PREFIXO_PERSONAGEM } from '@/utils/pessoaLocal'
import { anotarDublagens } from '@/composables/useObrasDubladas'
import { CHAVE_CACHE_DUBLAGENS } from '@/utils/vozes'
import * as dadosObra from '@/repositorios/dublagens/obra'
import * as dadosDubladores from '@/repositorios/dublagens/dubladores'
import * as dadosExclusoes from '@/repositorios/dublagens/exclusoes'
import { limparNomeEstudio } from '@/utils/nomeEstudio'
import { comPersonagemDublado as comPersonagem } from '@/utils/personagemDublado'
import { useContaStore } from '@/stores/conta'

/*
 * Dubladores por obra: dados.value[chaveDaObra][atorId] = { lista: [{ id, nome, foto, estudio, temporadas, observacao, origem }], personagem? }
 *   personagem: o nome do personagem na dublagem brasileira (da ficha), quando difere do TMDB
 * Cache local com TTL para não ler o Firestore a cada abertura do título.
 */

// Aceita o formato novo ({ lista }) e o antigo ({ id, nome, foto })
const listaDe = (valor) => {
  if (Array.isArray(valor?.lista)) {
    return valor.lista.filter((d) => d?.nome)
      .map((d) => (d.estudio ? { ...d, estudio: limparNomeEstudio(d.estudio) } : d))
  }
  if (valor?.nome) return [{ id: valor.id || null, nome: valor.nome, foto: valor.foto || null, estudio: null, temporadas: [] }]
  return []
}

const DIA = 24 * 60 * 60 * 1000

export const useDublagensStore = defineStore('dublagens', () => {
  /*
   * Cache da dublagem no navegador: só as MAX_OBRAS obras abertas mais recentemente.
   * Sem limite, a importação em lote enchia o localStorage (~5 MB por site) e o
   * navegador parava de salvar até o login. Tudo aqui é descartável: vem do Firestore.
   */
  const MAX_OBRAS = 150
  const MAX_TENTATIVAS = 1500
  // estourou mesmo assim: guarda bem menos e segue (try: pode disparar antes de todos os caches existirem)
  const semEspaco = () => () => { try { podar(30) } catch { /* sem espaço: segue só na memória */ } }
  const opcoes = { onError: semEspaco() }
  const dados = useLocalStorage(CHAVE_CACHE_DUBLAGENS, {}, opcoes)
  const atualizados = useLocalStorage('mustwatch:dublagens-cache-atualizado', {}, opcoes)
  const fontes = useLocalStorage('mustwatch:dublagens-fontes', {}, opcoes)
  const fichas = useLocalStorage('mustwatch:dublagens-fichas', {}, opcoes) // chave -> { versoes }
  const tentativas = useLocalStorage('mustwatch:dublagens-auto', {}, opcoes) // chave -> { status, em }
  const revisoes = useLocalStorage('mustwatch:dublagens-revisao', {}, opcoes) // chave -> { status, em } (conferida ou automática)
  const vozes = useLocalStorage('mustwatch:dublagens-vozes', {}, opcoes) // chave -> [vozes adicionais] (utils/vozesAdicionais.js)
  const destaques = useLocalStorage('mustwatch:dublagens-destaque', {}, opcoes) // chave -> [ids] (a ordem do admin)
  const semIdentificar = useLocalStorage('mustwatch:dublagens-por-identificar', {}, opcoes) // chave -> [atorIds] ("Por identificar" na wiki)
  // chave -> { completude, dublanetConferido }: o que o admin vê no topo do título (utils/completudeDublagem.js)
  const conferencias = useLocalStorage('mustwatch:dublagens-conferencia', {}, opcoes)

  // mantém só as obras mais recentes (por data de atualização) em todos os caches
  function podar(maximo = MAX_OBRAS) {
    const ordenadas = Object.entries(atualizados.value || {}).sort((a, b) => Number(b[1]) - Number(a[1]))
    const manter = new Set(ordenadas.slice(0, maximo).map(([chave]) => chave))
    const filtrar = (obj) => Object.fromEntries(Object.entries(obj || {}).filter(([chave]) => manter.has(chave)))
    if (Object.keys(dados.value || {}).length > manter.size) dados.value = filtrar(dados.value)
    if (ordenadas.length > manter.size) atualizados.value = filtrar(atualizados.value)
    if (Object.keys(fontes.value || {}).length > manter.size) fontes.value = filtrar(fontes.value)
    if (Object.keys(fichas.value || {}).length > manter.size) fichas.value = filtrar(fichas.value)
    if (Object.keys(revisoes.value || {}).length > manter.size) revisoes.value = filtrar(revisoes.value)
    if (Object.keys(vozes.value || {}).length > manter.size) vozes.value = filtrar(vozes.value)
    if (Object.keys(destaques.value || {}).length > manter.size) destaques.value = filtrar(destaques.value)
    if (Object.keys(semIdentificar.value || {}).length > manter.size) semIdentificar.value = filtrar(semIdentificar.value)
    if (Object.keys(conferencias.value || {}).length > manter.size) conferencias.value = filtrar(conferencias.value)
    const tents = Object.entries(tentativas.value || {})
    if (tents.length > MAX_TENTATIVAS) {
      tentativas.value = Object.fromEntries(tents.sort((a, b) => Number(b[1]?.em || 0) - Number(a[1]?.em || 0)).slice(0, MAX_TENTATIVAS))
    }
  }
  podar() // caches antigos (de antes do limite) já começam enxutos
  watch(() => Object.keys(atualizados.value || {}).length, (n) => { if (n > MAX_OBRAS + 20) podar() })
  const TTL = 30 * 60 * 1000

  async function carregar(chave, forcar = false) {
    if (!chave) return {}
    const valido = dados.value?.[chave]
      && Date.now() - Number(atualizados.value?.[chave] || 0) < TTL
    if (valido && !forcar) return dados.value[chave]

    try {
      return usarLido(chave, await dadosObra.carregarDublagens(chave))
    } catch (erro) {
      console.warn('[Must Watch] Não foi possível carregar as dublagens:', erro)
      return dados.value?.[chave] || {}
    }
  }

  /*
   * Um documento já lido (no formato de carregarDublagens) entra no cache como se tivesse sido carregado:
   * a ferramenta "Completar com o DubLanet" lê a lista e não precisa ler cada obra de novo.
   */
  function usarLido(chave, lido) {
    const { atores, fonte, autoImport, ficha, revisao, vozesAdicionais, destaque, porIdentificar, completude, dublanetConferido, dublanetDiferente, faltaDublanet } = lido
    conferencias.value = { ...conferencias.value, [chave]: { completude: completude || null, dublanetConferido: dublanetConferido || 0, dublanetDiferente: dublanetDiferente || null, faltaDublanet: Boolean(faltaDublanet) } }
    semIdentificar.value = { ...semIdentificar.value, [chave]: porIdentificar?.length ? porIdentificar : null }
    destaques.value = { ...destaques.value, [chave]: destaque?.length ? destaque : null }
    revisoes.value = { ...revisoes.value, [chave]: revisao }
    vozes.value = { ...vozes.value, [chave]: vozesAdicionais?.length ? vozesAdicionais : null }
    dados.value = { ...dados.value, [chave]: atores }
    fontes.value = { ...fontes.value, [chave]: fonte }
    fichas.value = { ...fichas.value, [chave]: ficha }
    tentativas.value = { ...tentativas.value, [chave]: autoImport }
    atualizados.value = { ...atualizados.value, [chave]: Date.now() }
    return atores
  }

  // Apaga toda a dublagem da obra (listas, fonte e índices) e atualiza o cache local
  async function apagarObra(chave) {
    // editor: apagar a obra inteira vira pedido para o admin
    if (viaEditor()) return pedir({ tipo: 'obra', chave })
    const resultado = await dadosExclusoes.apagarDublagemObra(chave)
    if (!resultado) return null
    anotarDublagens([[chave, false, true]])
    dados.value = { ...dados.value, [chave]: {} }
    fontes.value = { ...fontes.value, [chave]: null }
    fichas.value = { ...fichas.value, [chave]: null }
    revisoes.value = { ...revisoes.value, [chave]: null }
    vozes.value = { ...vozes.value, [chave]: null }
    destaques.value = { ...destaques.value, [chave]: null }
    tentativas.value = { ...tentativas.value, [chave]: { status: 'apagado', em: Date.now() } }
    atualizados.value = { ...atualizados.value, [chave]: Date.now() }
    return resultado
  }

  // Exclui um dublador de todas as obras; as obras afetadas são relidas ao abrir
  async function excluirDublador(id) {
    const resultado = await dadosExclusoes.excluirDublador(id)
    if (resultado) esquecer(resultado.obras)
    return resultado
  }

  // Esquece o cache local dessas obras (próxima abertura lê do Firestore)
  function esquecer(chaves = []) {
    if (!chaves.length) return
    const novos = { ...atualizados.value }
    for (const c of chaves) delete novos[c]
    atualizados.value = novos
  }

  const fonteDe = (chave) => (chave ? fontes.value?.[chave] || null : null)
  /* a conferência da dublagem da obra: { status: 'automatica' | 'conferida', em } ou null (cadastrada à mão) */
  // vozes adicionais da obra ("Outras vozes"): sem personagem nem ator (utils/vozesAdicionais.js)
  const vozesDe = (chave) => (chave ? vozes.value?.[chave] || [] : [])
  /* "Dubladores desta obra": a ordem escolhida pelo admin (ids) ou [] (ordem automática) */
  const destaqueDe = (chave) => (chave ? destaques.value?.[chave] || [] : [])
  async function salvarDestaque(chave, ids) {
    const lista = await dadosObra.salvarDestaque(chave, ids)
    if (lista) destaques.value = { ...destaques.value, [chave]: lista.length ? lista : null }
    return Boolean(lista)
  }
  /*
   * Grava a lista inteira (já somada, ou sem a que saiu) e acerta a página de quem entrou ou saiu
   * (dubladores/{id}.vozesAdicionais), num lote só (utils/gravacoesDublagem.js).
   * obra: { tipo, id, titulo, poster, ano } — o resumo que vai para a página do dublador.
   */
  async function salvarVozesAdicionais(chave, lista = [], obra = {}) {
    if (!chave || viaEditor()) return false
    const { limparVozes } = await import('@/utils/vozesAdicionais')
    const limpas = limparVozes(lista)
    const antes = vozesDe(chave)
    const ok = await dadosObra.salvarDublagensEmLote(chave, [], obra, { vozesAdicionais: limpas, vozesAntes: antes })
    if (!ok) return false
    vozes.value = { ...vozes.value, [chave]: limpas.length ? limpas : null }
    for (const v of [...limpas, ...antes]) esquecerDublador(idDaPessoa(v))
    return true
  }
  /*
   * A voz adicional vira dubladora do ator (Elenco → Vozes adicionais → microfone). Uma gravação:
   * a lista do ator com ela e, sem `manter`, as vozes adicionais sem ela.
   * ator: { id, nome, foto, personagem } do elenco; obra: o título (para os índices).
   */
  async function vincularVozAoAtor(chave, voz, ator, obra = {}, { manter = false } = {}) {
    const { listaComAVoz, pessoaDaVoz, semAVoz } = await import('@/utils/vozesAdicionais')
    const lista = listaComAVoz(dubladoresDe(chave, ator.id), voz)
    const extras = manter ? {} : { vozesAdicionais: semAVoz(vozesDe(chave), pessoaDaVoz(voz)) }
    return definirLote(chave, [{ ator, lista }], obra, extras)
  }
  async function tirarVozAdicional(chave, pessoa, obra = {}) {
    const { semAVoz } = await import('@/utils/vozesAdicionais')
    return salvarVozesAdicionais(chave, semAVoz(vozesDe(chave), pessoa), obra)
  }
  const revisaoDe = (chave) => (chave ? revisoes.value?.[chave] || null : null)
  /* ─── completude e DubLanet (admin; components/titulo/CompletudeDublagem.vue) ─── */
  const conferenciaDe = (chave) => conferencias.value?.[chave] || { completude: null, dublanetConferido: 0, dublanetDiferente: null }
  // o lote achou atores com outro dublador no DubLanet (null: apaga a anotação)
  async function marcarDublanetDiferente(chave, valor) {
    try {
      await dadosObra.marcarDublanetDiferente(chave, valor)
      conferencias.value = { ...conferencias.value, [chave]: { ...conferenciaDe(chave), dublanetDiferente: valor?.n ? valor : null } }
    } catch (erro) {
      console.warn('[Must Watch] Não foi possível anotar a diferença do DubLanet:', erro?.message || erro)
    }
  }
  // grava só quando o que a lista da Auditoria usa mudou (utils/completudeDublagem.js → completudeMudou)
  async function salvarCompletude(chave, completude) {
    if (!chave || !completude || !completudeMudou(conferenciaDe(chave).completude, completude)) return false
    conferencias.value = { ...conferencias.value, [chave]: { ...conferenciaDe(chave), completude } }
    try {
      return await dadosObra.salvarCompletude(chave, completude)
    } catch (erro) {
      console.warn('[Must Watch] Não foi possível guardar a completude:', erro?.message || erro)
      return false
    }
  }
  // o DubLanet estava fora do ar: a obra entra (ou sai) da fila "Completar com o DubLanet" — só grava se muda
  async function marcarFaltaDublanet(chave, falta = true) {
    if (!chave || Boolean(conferenciaDe(chave).faltaDublanet) === Boolean(falta)) return true
    const ok = await dadosObra.marcarFaltaDublanet(chave, falta)
    if (ok) conferencias.value = { ...conferencias.value, [chave]: { ...conferenciaDe(chave), faltaDublanet: Boolean(falta) } }
    return ok
  }
  async function marcarDublanetConferido(chave, conferido = true) {
    const quando = conferido ? Date.now() : 0
    const ok = await dadosObra.marcarDublanetConferido(chave, quando)
    if (ok) conferencias.value = { ...conferencias.value, [chave]: { ...conferenciaDe(chave), dublanetConferido: quando } }
    return ok
  }

  async function marcarConferida(chave) {
    const ok = await dadosObra.marcarRevisao(chave, 'conferida')
    if (ok) revisoes.value = { ...revisoes.value, [chave]: { status: 'conferida', em: Date.now() } }
    return ok
  }
  // sempre no formato { versoes: [...] } (caches antigos tinham campos soltos)
  const fichaDe = (chave) => {
    const f = chave ? fichas.value?.[chave] : null
    return f ? normalizarFicha(f) : null
  }
  /*
   * Admin → Auditoria → "Versões trocadas": relê a obra, devolve o estúdio que sumiu da ficha como
   * versão própria e aponta os dubladores dele para ela (utils/versoesTrocadas.js). 1 leitura e
   * 1 gravação. → { ok, estudios, vozes } ou { ok: true, nada: true } (já estava certa)
   */
  async function consertarVersoes(chave) {
    const atores = await carregar(chave, true)
    const { consertarVersoes: consertar } = await import('@/utils/versoesTrocadas')
    const r = consertar(atores, fichaDe(chave))
    if (!r) return { ok: true, nada: true }
    await dadosObra.gravarVersoesConsertadas(chave, r.ficha, r.atores)
    const novos = { ...atores }
    for (const [atorId, lista] of Object.entries(r.atores)) novos[atorId] = { ...novos[atorId], lista }
    dados.value = { ...dados.value, [chave]: novos }
    fichas.value = { ...fichas.value, [chave]: r.ficha }
    return { ok: true, estudios: r.estudios, vozes: r.vozes }
  }

  // admin: edita direção, tradução e mídia da dublagem da obra
  // obra: { titulo, poster, ano } para a aba "Direção de dublagem" já mostrar a obra
  async function salvarFicha(chave, ficha, obra = {}) {
    if (viaEditor()) return salvarFichaDoEditor(chave, ficha)
    const limpa = await dadosObra.salvarFichaDublagem(chave, ficha)
    if (limpa) {
      fichas.value = { ...fichas.value, [chave]: limpa.versoes.length ? limpa : null }
      atualizarCreditos(chave, limpa, obra)
    }
    return Boolean(limpa)
  }

  /*
   * Direção e tradução na página da pessoa, na hora (sem esperar o domingo). Não segura quem
   * salvou: roda depois e, se falhar, a rotina de domingo acerta.
   */
  function atualizarCreditos(chave, ficha, obra = {}) {
    import('@/repositorios/indices')
      .then(({ atualizarCreditosFicha }) => atualizarCreditosFicha(chave, ficha, obra))
      .catch((erro) => console.warn('[Must Watch] Direção/tradução ficam para o domingo:', erro))
  }

  function dubladoresDe(chave, atorId) {
    if (!chave || !atorId) return []
    return listaDe(dados.value?.[chave]?.[String(atorId)])
  }

  /* o nome do personagem na dublagem brasileira (da ficha), ou null: utils/personagemDublado.js */
  function personagemDe(chave, atorId) {
    if (!chave || !atorId) return null
    const nome = dados.value?.[chave]?.[String(atorId)]?.personagem
    return typeof nome === 'string' && nome.trim() ? nome.trim() : null
  }
  /* a pessoa do elenco com o nome brasileiro do personagem (o original fica em personagemOriginal) */
  const comPersonagemDublado = (chave, pessoa) => comPersonagem(pessoa, personagemDe(chave, pessoa?.id))

  const temDublagem = (chave) =>
    Object.values(dados.value?.[chave] || {}).some((v) => listaDe(v).length)
  // a marca "D" do admin nos cartões vê na hora o que esta sessão leu ou gravou (o índice é semanal)
  watch(dados, (d) => anotarDublagens(Object.keys(d || {}).filter(temDublagem).map((c) => [c, true])), { immediate: true })

  /*
   * Importação automática: só quando a obra não tem nenhum dublador e
   * não houve tentativa recente. "sem-pagina" tenta de novo em 30 dias,
   * "erro" no dia seguinte; "importado" nunca mais (já tem dados).
   */
  function precisaAutoImportar(chave) {
    if (!chave || temDublagem(chave)) return false
    const t = tentativas.value?.[chave]
    if (!t?.status) return true
    const idade = Date.now() - Number(t.em || 0)
    if (t.status === 'sem-pagina') return idade > 30 * DIA
    if (t.status === 'erro') return idade > DIA
    return false
  }

  const tentativaDe = (chave) => (chave ? tentativas.value?.[chave] || null : null)

  async function marcarTentativa(chave, status, pagina = null) {
    tentativas.value = { ...tentativas.value, [chave]: { status, em: Date.now() } }
    try {
      await dadosObra.marcarAutoImport(chave, status, pagina)
    } catch (erro) {
      console.warn('[Must Watch] Não foi possível registrar a tentativa de importação:', erro)
    }
  }

  /*
   * ─── Editor (functions/editores.js) ─────────────────────────────────────────
   * Quem é editor e não é admin grava pela função do servidor, que confere tudo. Tirar
   * dublador, versão da ficha ou a dublagem inteira (e qualquer mudança numa obra conferida)
   * vira pedido para o admin aprovar. As funções devolvem { ok, aviso } para a tela avisar.
   */
  const conta = useContaStore()
  const viaEditor = () => Boolean(conta.usuario?.editor && !conta.usuario?.admin)
  const AVISO_PEDIDO = 'Pedido enviado: tirar dublagem precisa da aprovação do admin'
  const AVISO_CONFERIDA = 'Esta obra já foi conferida: a mudança foi como pedido ao admin'
  const restantesTexto = (n) => (Number.isInteger(n) ? `${n === 1 ? 'falta 1 obra' : `faltam ${n} obras`} hoje` : '')
  /* a pessoa do dublador: id do TMDB ou id local (a mesma conta do servidor, functions/editores.js) */
  const pessoaDoDublador = (d) => (Number(d?.id) > 0 ? `t${Number(d.id)}` : `l${d?.local || idLocalDe(d?.nome) || ''}`)
  const editores = () => import('@/repositorios/editores')
  async function salvarComoEditor(...args) {
    return (await editores()).salvarComoEditor(...args)
  }
  async function pedir(pedido) {
    try {
      await (await editores()).pedirExclusao(pedido)
      return { ok: true, aviso: pedido.tipo === 'obra' ? 'Pedido enviado: o admin decide se apaga' : AVISO_PEDIDO }
    } catch (erro) {
      return { ok: false, aviso: erro?.message || 'Não foi possível enviar o pedido' }
    }
  }
  // o servidor completa: o "antes" vem do banco e o ator, do TMDB
  const pedirAtores = (chave, entradas) => pedir({
    tipo: 'atores', chave,
    itens: entradas.map((e) => ({
      ator: { id: e.ator.id, personagem: e.ator.personagem || null },
      depois: (e.lista || []).filter((d) => d?.nome),
    })),
  })
  async function salvarFichaDoEditor(chave, ficha) {
    const antes = fichaDe(chave)?.versoes || []
    const nova = normalizarFicha(ficha)
    const pedido = { tipo: 'ficha', chave, depois: nova }
    if (nova.versoes.length < antes.length) return pedir(pedido)
    try {
      const { salvarFichaComoEditor } = await editores()
      const limpa = await salvarFichaComoEditor(chave, ficha)
      fichas.value = { ...fichas.value, [chave]: limpa.versoes.length ? limpa : null }
      return { ok: true, aviso: 'Ficha da dublagem salva ✓' }
    } catch (erro) {
      if (['conferida', 'exclusao'].includes(erro.motivo)) {
        const r = await pedir(pedido)
        return r.ok ? { ok: true, aviso: AVISO_CONFERIDA } : r
      }
      return { ok: false, aviso: erro.message }
    }
  }

  const porDublador = {}
  const perfilPorDublador = {}
  const porAtor = {}

  /*
   * Grava vários atores de uma obra num lote só.
   * entradas: [{ ator: { id, nome, foto, personagem }, lista: [{ id?, nome, foto?, estudio?, temporadas? }] }]
   * extras:   { fonte?, autoImport? }
   */
  async function definirLote(chave, entradas, obra = {}, extras = {}) {
    if (!chave || !entradas?.length) return false
    const serie = obra.tipo === 'serie'
    // sem o nome brasileiro do personagem na entrada (edição à mão, estúdios em lote…), vai o já
    // gravado: os índices (página da pessoa, busca) não voltam para o nome do TMDB
    let completas = entradas
      .filter((e) => e.ator?.id)
      .map((e) => {
        const personagemBr = e.ator.personagemBr || personagemDe(chave, e.ator.id)
        return { ...e, ator: personagemBr ? { ...e.ator, personagemBr } : e.ator, anteriores: dubladoresDe(chave, e.ator.id) }
      })
    let aviso = null
    try {
      if (viaEditor()) {
        // editor: o que tira dublador vira pedido; o resto vai pela função do servidor
        // tira alguém que estava (pela pessoa, como o servidor confere)
        const tira = (e) => {
          const agora = new Set((e.lista || []).filter((d) => d?.nome).map(pessoaDoDublador))
          return e.anteriores.some((d) => !agora.has(pessoaDoDublador(d)))
        }
        const pedidos = completas.filter(tira)
        if (pedidos.length) {
          const r = await pedirAtores(chave, pedidos)
          if (!r.ok) return r
        }
        completas = completas.filter((e) => !tira(e))
        if (!completas.length && !extras.ficha && !extras.fonte?.url) return { ok: true, aviso: AVISO_PEDIDO }
        try {
          const r = await salvarComoEditor(chave, completas, extras)
          aviso = [pedidos.length ? 'Salvo ✓ · o que saiu foi como pedido ao admin' : 'Salvo ✓', restantesTexto(r?.restantes)].filter(Boolean).join(' · ')
        } catch (erro) {
          // obra conferida (ou algo que o servidor entende como exclusão): tudo vira pedido
          if (['conferida', 'exclusao'].includes(erro.motivo)) {
            const envios = []
            if (completas.length) envios.push(pedirAtores(chave, completas))
            if (extras.ficha) envios.push(pedir({ tipo: 'ficha', chave, depois: normalizarFicha(extras.ficha) }))
            const respostas = await Promise.all(envios)
            const falhou = respostas.find((r) => !r.ok)
            if (falhou) return falhou
            return { ok: true, aviso: erro.motivo === 'conferida' ? AVISO_CONFERIDA : AVISO_PEDIDO }
          }
          return { ok: false, aviso: erro.message }
        }
      } else {
        // a ficha já gravada dá o estúdio de cada versão ao índice do dublador (página do estúdio)
        // vozes adicionais: as de antes vão junto, para tirar a obra da página de quem saiu
        const vozesAntes = Array.isArray(extras.vozesAdicionais) ? vozesDe(chave) : undefined
        const ok = await dadosObra.salvarDublagensEmLote(chave, completas, obra, { versoesDaObra: fichaDe(chave)?.versoes || [], ...extras, ...(vozesAntes ? { vozesAntes } : {}) })
        if (!ok) return false
        if (extras.ficha) atualizarCreditos(chave, normalizarFicha(extras.ficha), obra) // importação com ficha
      }

      const atores = { ...(dados.value?.[chave] || {}) }
      for (const { ator, lista, anteriores } of completas) {
        const atorId = String(ator.id)
        const limpa = (lista || []).filter((d) => d?.nome).map((d) => ({
          id: d.id || null,
          local: d.id ? null : (d.local || idLocalDe(d.nome)),
          nome: d.nome,
          foto: d.foto || null,
          estudio: d.estudio || null,
          estudios: Array.isArray(d.estudios) && d.estudios.length > 1 ? d.estudios : null,
          temporadas: lista.length > 1 && serie ? limparTemporadas(d.temporadas) : [],
          ...separarPapel(d), // observacao e papel (utils/papelDublador.js)
          imagem: imagemDoPapel(d.imagem), // a foto do personagem, da wiki
          versoes: limparVersoesDoDublador(d.versoes),
          origem: origemValida(d.origem),
        }))
        if (limpa.length) atores[atorId] = { lista: limpa, ...(ator.personagemBr ? { personagem: ator.personagemBr } : {}) }
        else delete atores[atorId]
        // as páginas das pessoas envolvidas precisam recarregar
        for (const d of [...anteriores, ...limpa]) {
          const idPessoa = idDaPessoa(d)
          if (idPessoa) { delete porDublador[idPessoa]; delete perfilPorDublador[idPessoa] }
        }
        delete porAtor[atorId]
      }
      dados.value = { ...dados.value, [chave]: atores }
      atualizados.value = { ...atualizados.value, [chave]: Date.now() }
      if (extras.fonte?.url) fontes.value = { ...fontes.value, [chave]: { nome: extras.fonte.nome, url: extras.fonte.url } }
      if (extras.ficha?.versoes?.length) fichas.value = { ...fichas.value, [chave]: extras.ficha }
      if (Array.isArray(extras.vozesAdicionais) && !viaEditor()) {
        for (const v of [...extras.vozesAdicionais, ...vozesDe(chave)]) esquecerDublador(idDaPessoa(v))
        vozes.value = { ...vozes.value, [chave]: extras.vozesAdicionais.length ? extras.vozesAdicionais : null }
      }
      if (typeof extras.faltaDublanet === 'boolean' && !viaEditor()) conferencias.value = { ...conferencias.value, [chave]: { ...conferenciaDe(chave), faltaDublanet: extras.faltaDublanet } }
      if (extras.autoImport?.status) tentativas.value = { ...tentativas.value, [chave]: { status: extras.autoImport.status, em: Date.now() } }
      if (extras.revisao && !viaEditor()) revisoes.value = { ...revisoes.value, [chave]: { status: extras.revisao, em: Date.now() } }
      return aviso ? { ok: true, aviso } : true
    } catch (erro) {
      console.warn('[Must Watch] Não foi possível salvar os dubladores:', erro)
      // recusado pelas regras e o motivo foi achado (limite de obras, sessão sem admin): vai para o aviso
      return erro?.mensagem ? { ok: false, aviso: erro.mensagem } : false
    }
  }

  // Um ator só (modal de cadastro manual)
  const definir = (chave, ator, lista, obra = {}) => definirLote(chave, [{ ator, lista }], obra)

  // Obras que uma pessoa dublou (cache em memória durante a sessão), com as de "outras vozes"
  const vozesPorDublador = {}
  // a página da pessoa precisa reler (entrou ou saiu de alguma obra)
  function esquecerDublador(id) {
    if (!id) return
    delete porDublador[id]; delete perfilPorDublador[id]; delete vozesPorDublador[id]
  }
  async function carregarDadosDublador(dubladorId) {
    if (!dubladorId) return { obras: [], perfil: null, vozesAdicionais: [] }
    if (porDublador[dubladorId] && perfilPorDublador[dubladorId]) {
      return { obras: porDublador[dubladorId], perfil: perfilPorDublador[dubladorId], vozesAdicionais: vozesPorDublador[dubladorId] || [] }
    }
    try {
      const resultado = await dadosDubladores.carregarPerfilEDublagensDoDublador(dubladorId)
      porDublador[dubladorId] = resultado.obras
      perfilPorDublador[dubladorId] = resultado.perfil
      vozesPorDublador[dubladorId] = resultado.vozesAdicionais || []
      return resultado
    } catch (erro) {
      console.warn('[Must Watch] Não foi possível carregar o perfil do dublador:', erro)
      return { obras: porDublador[dubladorId] || [], perfil: perfilPorDublador[dubladorId] || null, vozesAdicionais: vozesPorDublador[dubladorId] || [] }
    }
  }

  /* as obras de um dublador só se já estão na sessão (nenhuma leitura): a página do personagem usa */
  const obrasEmCache = (dubladorId) => porDublador[String(dubladorId)] || porDublador[dubladorId] || null

  async function carregarPerfilDublador(dubladorId) {
    const resultado = await carregarDadosDublador(dubladorId)
    return resultado.perfil
  }

  async function obrasDublada(dubladorId) {
    const resultado = await carregarDadosDublador(dubladorId)
    return resultado.obras
  }

  async function salvarPerfilDublador(dubladorId, perfil) {
    if (!dubladorId) return false
    try {
      const ok = await dadosDubladores.salvarPerfilDublador(dubladorId, perfil)
      if (!ok) return false
      // mantém o que o perfil já tinha (nome, voz oficial, destaques): antes sumiam ao salvar a situação
      perfilPorDublador[dubladorId] = {
        ...(perfilPorDublador[dubladorId] || {}),
        falecido: perfil.falecido === true,
        emAtividade: perfil.emAtividade === true,
        situacao: ['ativo', 'aposentado', 'falecido'].includes(perfil.situacao) ? perfil.situacao : null,
        urlApoio: String(perfil.urlApoio || '').trim(),
      }
      return true
    } catch (erro) {
      console.warn('[Must Watch] Não foi possível salvar o perfil do dublador:', erro)
      return false
    }
  }

  /* os personagens em destaque (utils/personagensDaObra.js → comDestaques): grava e atualiza o perfil guardado */
  async function salvarDestaquesDoDublador(dubladorId, destaques) {
    if (!dubladorId) return false
    const ok = await dadosDubladores.salvarDestaquesDoDublador(dubladorId, destaques)
    if (ok && perfilPorDublador[dubladorId]) perfilPorDublador[dubladorId] = { ...perfilPorDublador[dubladorId], personagensDestaque: destaques }
    return ok
  }

  // Quem já dublou um ator, obra por obra (cache em memória durante a sessão)
  async function dubladoresDoAtor(atorId) {
    if (!atorId) return []
    if (porAtor[atorId]) return porAtor[atorId]
    try {
      porAtor[atorId] = await dadosDubladores.carregarDubladoresDoAtor(atorId)
      return porAtor[atorId]
    } catch (erro) {
      console.warn('[Must Watch] Não foi possível carregar os dubladores do ator:', erro)
      return []
    }
  }

  /*
   * Atualiza o nome/foto copiados de uma pessoa em todos os registros de dublagem
   * e descarta os caches locais afetados (as telas recarregam na próxima abertura).
   */
  async function sincronizarPessoa(pessoaId, dadosPessoa) {
    try {
      const total = await dadosDubladores.sincronizarPessoa(pessoaId, dadosPessoa)
      const id = Number(pessoaId)
      delete porDublador[id]
      delete perfilPorDublador[id]
      delete porAtor[id]
      // obras em cache que citam a pessoa voltam a ser lidas do Firestore
      const citaPessoa = (atores) => Object.entries(atores || {}).some(([atorId, v]) =>
        Number(atorId) === id || listaDe(v).some((d) => Number(d.id) === id))
      const expiradas = Object.keys(dados.value || {}).filter((chave) => citaPessoa(dados.value[chave]))
      if (expiradas.length) {
        const novos = { ...atualizados.value }
        for (const chave of expiradas) delete novos[chave]
        atualizados.value = novos
      }
      return { ok: true, total }
    } catch (erro) {
      console.warn('[Must Watch] Não foi possível sincronizar a pessoa:', erro)
      return { ok: false, total: 0 }
    }
  }

  // depois de mover dublagens entre pessoas: esquece o que estava em cache das duas e das obras
  function esquecerTransferencia(origemId, destinoCacheId, r) {
    for (const id of [origemId, destinoCacheId]) {
      if (id !== null && id !== undefined && id !== '') esquecerDublador(id) // obras, perfil e vozes adicionais
    }
    for (const atorId of r.atores) delete porAtor[atorId]
    if (r.obras.length) {
      const novos = { ...atualizados.value }
      for (const chave of r.obras) delete novos[chave]
      atualizados.value = novos
    }
  }

  /* Transfere dublagens de uma pessoa para outra (ex.: homônimo errado da importação);
     chavesVozes: as obras de vozes adicionais que vão junto (true = todas) */
  async function transferirDublagens(origemId, destino, chavesIndice, chavesVozes = []) {
    try {
      const r = await dadosDubladores.transferirDublagens(origemId, destino, chavesIndice, chavesVozes)
      esquecerTransferencia(origemId, destino?.id ? Number(destino.id) : (destino?.local || idLocalDe(destino?.nome || '')), r)
      return { ok: true, ...r }
    } catch (erro) {
      console.warn('[Must Watch] Não foi possível transferir as dublagens:', erro)
      return { ok: false, transferidas: 0, vozes: 0, atores: [], obras: [] }
    }
  }

  /* outra pessoa junto de uma que já está nas obras ("Dividir": "Fulano/Beltrano" → os dois) */
  async function incluirJunto(referencia, nova, chavesIndice, chavesVozes = []) {
    try {
      const r = await dadosDubladores.incluirJunto(referencia, nova, chavesIndice, chavesVozes)
      esquecerTransferencia(referencia?.id ?? referencia?.local, nova?.id ?? (nova?.local || idLocalDe(nova?.nome || '')), r)
      return { ok: true, ...r }
    } catch (erro) {
      console.warn('[Must Watch] Não foi possível incluir junto:', erro)
      return { ok: false, obras: [], atores: [] }
    }
  }

  /* o nome de uma pessoa só do app, sem trocar o id ("Consertar nomes": "Fulano." → "Fulano") */
  async function renomearPessoaLocal(localId, nome) {
    try {
      const n = await dadosDubladores.renomearPessoaLocal(localId, nome)
      if (n) esquecerTransferencia(localId, localId, { atores: [], obras: [] })
      return { ok: n > 0, documentos: n }
    } catch (erro) {
      console.warn('[Must Watch] Não foi possível renomear:', erro)
      return { ok: false, documentos: 0 }
    }
  }

  /*
   * "Não é dublador": as dublagens do ator do TMDB passam para a pessoa do app com o mesmo
   * nome (o dublador de verdade). Desativar a pessoa fica a cargo de quem chama.
   */
  async function desligarDoTmdb(pessoaId, nome) {
    try {
      const r = await dadosExclusoes.desligarDubladorDoTmdb(pessoaId, nome)
      if (!r) return null
      esquecerTransferencia(Number(pessoaId), r.destinoId, r)
      return r
    } catch (erro) {
      console.warn('[Must Watch] Não foi possível desligar o dublador do TMDB:', erro)
      return null
    }
  }

  /*
   * Os atores que a dublagem tem e o elenco do TMDB do título não: os só do Must Watch (mw-nome,
   * sem foto e sem página) e os do TMDB fora do elenco da obra (a ficha cita, a busca de pessoas
   * achou pelo nome: têm foto e página). Entram no elenco da página depois dos do TMDB.
   * idsDoElenco: os ids já mostrados (não repete quem o TMDB passou a creditar).
   */
  const nomeDoIdLocal = (id) => id.replace(/^mw-/, '').replace(/-/g, ' ').replace(/(^|\s)\S/g, (c) => c.toUpperCase())
  function atoresLocais(chave, idsDoElenco = null) {
    const ja = idsDoElenco ? new Set([...idsDoElenco].map(String)) : null
    return Object.entries(dados.value?.[chave] || {})
      .filter(([id, v]) => (ehIdLocal(id) || v?.foraDoElenco) && listaDe(v).length && !ja?.has(String(id)))
      .map(([id, v]) => (ehIdDePersonagem(id)
        // "só o personagem" (utils/pessoaLocal.js): nenhum ator — o cartão mostra o personagem no lugar do nome
        ? { id, nome: '', personagem: v?.personagem || nomeDoIdLocal(`mw-${id.slice(PREFIXO_PERSONAGEM.length)}`), foto: null, soNoApp: true, soPersonagem: true }
        : ehIdLocal(id)
        ? { id, nome: v?.nome || nomeDoIdLocal(id), personagem: v?.personagem || '', foto: null, soNoApp: true }
        : { id: Number(id), nome: v?.nome || '', personagem: v?.personagem || '', foto: v?.foto || null, foraDoElenco: true }))
      .filter((a) => a.nome || a.soPersonagem)
  }

  // a wiki diz "Por identificar" e o ator ainda não tem dublador (a aba Elenco mostra)
  const porIdentificar = (chave, atorId) => Boolean(atorId) && (semIdentificar.value?.[chave] || []).includes(String(atorId))
    && !dubladoresDe(chave, atorId).length

  return {
    transferirDublagens,
    renomearPessoaLocal,
    incluirJunto,
    porIdentificar,
    atoresLocais,
    desligarDoTmdb,
    sincronizarPessoa,
    dados, carregar, usarLido, esquecer, apagarObra, excluirDublador, fonteDe, revisaoDe, marcarConferida, fichaDe, salvarFicha, consertarVersoes,
    vozesDe, destaqueDe, salvarDestaque, salvarVozesAdicionais, tirarVozAdicional, vincularVozAoAtor, dubladoresDe, personagemDe, comPersonagemDublado, temDublagem,
    precisaAutoImportar, marcarTentativa, tentativaDe,
    conferenciaDe, salvarCompletude, marcarDublanetConferido, marcarDublanetDiferente, marcarFaltaDublanet,
    definir, definirLote, obrasDublada, obrasEmCache, carregarDadosDublador, carregarPerfilDublador, salvarPerfilDublador, salvarDestaquesDoDublador, dubladoresDoAtor,
  }
})
