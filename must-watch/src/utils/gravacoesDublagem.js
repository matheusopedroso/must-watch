/*
 * As gravações de uma dublagem: o que muda em cada documento quando se grava o dublador de um ou
 * vários atores de uma obra. Só regra, sem banco (por isso dá para testar e para o editor usar):
 *   admin  → services/firebase/dublagens/obra.js grava direto (batch)
 *   editor → services/firebase/editores.js manda para o servidor (functions/editores.js), que confere
 * Testes em tests/editores-servidor.test.mjs (as gravações passam pela conferência do servidor).
 */
import { imagemDoPapel, imagensPorPapelValidas, separarPapel } from '@/utils/papelDublador'
import { ehIdDePersonagem, ehIdLocal, idLocalDe } from '@/utils/pessoaLocal'
import { origemValida } from '@/utils/origemDublagem'
import { limparEstudiosPorTemporada, nomesDosEstudios } from '@/utils/estudiosDublagem'
import { limparTemporadas } from '@/utils/temporadas'
import { normalizarFicha } from '@/utils/fichaDublagem'
import { limparVozes, pessoaDaVoz } from '@/utils/vozesAdicionais'
import { anoDaDublagem, limparVersoesDoDublador, versoesParaOAno } from '@/utils/versoesDublagem'
import { limparNomeEstudio } from '@/utils/nomeEstudio'
import { entradaParaGravar } from '@/utils/indiceCompacto'
import { naoEhNomeDePessoa } from '@/utils/nomeDePessoa'

export const REVISOES = ['automatica', 'conferida']

/*
 * Índice reverso: dubladores/{idTmdbDoDublador}
 *   { obras: { "<chave>|<atorId>": { chave, tipo, id, titulo, poster, ano,
 *                                   atorId, atorNome, atorFoto, personagem } } }
 * É o que alimenta a seção "Dublagens" na página da pessoa.
 * Gravado no mesmo batch da dublagem, então os dois nunca ficam divergentes.
 */
export const chaveIndiceDublagem = (chave, atorId) => `${chave}|${atorId}`

/* Fonte da dublagem: crédito (nome/url) + identidade da página na wiki (pageid/revid) */
export const numeroPositivo = (v) => (Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : null)
export function limparFonte(fonte, agora) {
  return {
    nome: String(fonte.nome || '').slice(0, 80),
    url: String(fonte.url).slice(0, 500),
    titulo: fonte.titulo ? String(fonte.titulo).slice(0, 300) : null,
    pageid: numeroPositivo(fonte.pageid),
    revid: numeroPositivo(fonte.revid),
    // os anos da página e da obra: a Auditoria confere se a página é mesmo a desta obra (remake de mesmo nome)
    anoPagina: anoValido(fonte.anoPagina),
    anoObra: anoValido(fonte.anoObra),
    importadoEm: agora,
  }
}
const anoValido = (v) => (String(v || '').match(/\b(18|19|20)\d{2}\b/) || [])[0] || null

/*
 * Formato por ator: atores[atorId] = { lista: [{ id, nome, foto, estudio, temporadas, versoes }], personagem?, atualizadoEm }
 *   personagem: o nome do personagem na dublagem brasileira (da ficha: "Ash Ketchum" para o
 *   "Satoshi" do TMDB; utils/personagemDublado.js). Vem em ator.personagemBr; sem ele, o campo
 *   gravado continua (a gravação é com merge) e os índices usam o do TMDB.
 * O formato antigo ({ id, nome, foto }) continua sendo lido pela store.
 *
 * Toda gravação de dublagem mexe em três lugares, sempre no mesmo lote:
 *   dublagens/{obra}          quem dubla cada ator nesta obra
 *   dubladores/{dublador}     obras de cada dublador (página do dublador)
 *   atoresDublados/{ator}     quem já dublou cada ator (página do ator)
 * Vários atores de uma obra vão num lote só: cada documento é gravado uma vez.
 */
export const idValidoDublagem = (v) => (Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : null)
/*
 * O ator da obra: o id do TMDB ou, para quem a wiki lista e o TMDB não tem no elenco, o id do
 * próprio app ("mw-fulano", utils/pessoaLocal.js) — o "ator só do Must Watch".
 */
export const idDoAtorDublagem = (v) => idValidoDublagem(v) ?? (ehIdLocal(v) && String(v).length <= 90 ? String(v) : null)
const textoDublagem = (v, max) => (v ? String(v).trim().slice(0, max) : null)

function limparListaDublagem(lista, tipo) {
  const limpa = (Array.isArray(lista) ? lista : [])
    .map((d) => {
      const id = idValidoDublagem(d?.id)
      const nome = textoDublagem(d?.nome, 120)
      // séries: mais de um estúdio por temporada; o principal fica em `estudio`
      const estudios = tipo === 'serie' ? limparEstudiosPorTemporada(d?.estudios) : []
      return {
        id,
        // sem TMDB: id do próprio app ("mw-nome"), para ter página e índice
        // (vira caminho de documento: dubladores/mw-…, então só no formato certo)
        local: id ? null : (typeof d?.local === 'string' && /^mw-[a-z0-9-]{1,87}$/.test(d.local) ? d.local : idLocalDe(nome)),
        nome,
        foto: textoDublagem(d?.foto, 300),
        estudio: estudios.length ? limparNomeEstudio(estudios[0].nome) : limparNomeEstudio(d?.estudio),
        estudios: estudios.length ? estudios.map((e) => ({ ...e, nome: limparNomeEstudio(e.nome) })) : null,
        temporadas: tipo === 'serie' ? limparTemporadas(d?.temporadas) : [],
        // opcional: por que este dublador (ex.: "Versão Estendida", "canções"); e o papel dele, quando
        // é outro personagem do mesmo ator original ("Saldeath"; o "como X" antigo da observação
        // passa para o campo aqui: utils/papelDublador.js)
        ...separarPapel(d),
        // a foto do personagem dele (da tabela da wiki; utils/papelDublador.js)
        imagem: imagemDoPapel(d?.imagem),
        // vários personagens no mesmo crédito (a voz original "Capachão / Borges"): a imagem de cada um
        imagensPorPapel: imagensPorPapelValidas(d?.imagensPorPapel),
        // em quais versões da ficha ele dubla ('v1', 'v2'…; utils/versoesDublagem.js); vazio = não marcado
        versoes: limparVersoesDoDublador(d?.versoes),
        // de onde veio o vínculo (manual, ficha, sugestao, wiki); antigos ficam null
        origem: origemValida(d?.origem),
      }
    })
    .filter((d) => d.nome && !naoEhNomeDePessoa(d.nome)) // última trava: "05", "A identificar" não viram pessoa
    .slice(0, 10)
  // temporadas só fazem sentido quando há mais de um dublador
  if (limpa.length === 1) limpa[0].temporadas = []
  return limpa
}

/*
 * Duas entradas para o MESMO ator numa gravação (duas linhas da ficha casaram com ele: "Teo Yoo (Hae Sung)" pelo
 * nome e "Mãe do Hae Sung" pelo personagem): antes a 2ª sobrescrevia a 1ª na obra — a voz certa sumia da obra e
 * ficava solta no índice dela (a limpeza de domingo apagava). Agora as listas se juntam: nada some; quem já está
 * (mesmo id do TMDB, mesmo id do app ou mesmo nome) não repete. O nome brasileiro do personagem fica o da 1ª
 * (a 2ª pode ser de outro personagem: "Mãe do Hae Sung" não vira o nome do Hae Sung).
 * Tests em tests/gravacoes-mesmo-ator.test.mjs.
 */
const chaveDaPessoa = (d) => (idValidoDublagem(d?.id) ? `t${idValidoDublagem(d.id)}` : d?.local ? `l${d.local}` : d?.nome ? `n${idLocalDe(d.nome)}` : null)
export function juntarEntradasDoMesmoAtor(entradas = []) {
  const porAtor = new Map()
  const saida = []
  for (const e of entradas) {
    const id = idDoAtorDublagem(e?.ator?.id)
    const ja = id ? porAtor.get(String(id)) : null
    if (!ja) {
      const nova = { ...e, lista: [...(Array.isArray(e?.lista) ? e.lista : [])], anteriores: [...(e?.anteriores || [])] }
      if (id) porAtor.set(String(id), nova)
      saida.push(nova)
      continue
    }
    const vistas = new Set(ja.lista.map(chaveDaPessoa).filter(Boolean))
    for (const d of Array.isArray(e.lista) ? e.lista : []) {
      const k = chaveDaPessoa(d)
      if (k && vistas.has(k)) continue
      if (k) vistas.add(k)
      ja.lista.push(d)
    }
    const antes = new Set(ja.anteriores.map(chaveDaPessoa).filter(Boolean))
    for (const d of e.anteriores || []) if (!antes.has(chaveDaPessoa(d))) ja.anteriores.push(d)
  }
  return saida
}

/*
 * As gravações de uma dublagem, sem gravar: [[caminho, valor]] — cada documento uma vez só.
 * O admin grava direto (acima); o editor manda estas mesmas gravações para o servidor
 * (functions/editores.js → salvarDublagemEditor), que confere antes de gravar.
 *   apagar(): o que vale "apagar este campo" (deleteField do Firestore, ou o marcador do editor)
 */
export function montarGravacoesDublagem(chave, entradas = [], obra = {}, extras = {}, { apagar = () => ({ __apagar: true }), agora = Date.now(), nomeDoAtor = (a) => a?.nome || '' } = {}) {
  const deleteField = apagar
  const tipo = obra.tipo === 'serie' ? 'serie' : 'filme'
  const dadosObra = {
    chave: String(chave),
    tipo,
    id: idValidoDublagem(obra.id),
    titulo: String(obra.titulo || '').slice(0, 200),
    poster: textoDublagem(obra.poster, 300),
    ano: obra.ano ? String(obra.ano).slice(0, 4) : null,
  }

  // versões da obra (a ficha que veio na importação, ou a já gravada): o estúdio de cada uma
  // as versões da obra: as gravadas E as da importação, juntas por id (a importada vence no mesmo id). A importação
  // de UM tópico de versão do DubLanet manda só a nova; sem as gravadas, quem está também numa antiga perdia o estúdio
  // dela no índice — e a rotina de domingo "acertava" 2.213 entradas (20/12/2026; functions/estudiosVersoes.js)
  const versoesGravadas = normalizarFicha({ versoes: extras.versoesDaObra }).versoes
  const versoesImportadas = normalizarFicha(extras.ficha).versoes
  const versoesObra = [...versoesGravadas.filter((v) => !versoesImportadas.some((x) => x.id === v.id)), ...versoesImportadas]
  // o ano de cada versão (a gravada e a importada, juntas por id): o ano da dublagem no índice
  const versoesComAno = versoesParaOAno(versoesGravadas, versoesImportadas)
  const estudiosNoIndice = (d) => {
    const nomes = nomesDosEstudios(d, versoesObra).map(limparNomeEstudio).filter(Boolean)
    const unicos = nomes.filter((n, i) => nomes.findIndex((x) => x.toLowerCase() === n.toLowerCase()) === i)
    return { estudio: d.estudio || unicos[0] || null, estudios: unicos.length > 1 ? unicos : null }
  }

  const atores = {}                // dublagens/{obra}.atores
  const porDublador = new Map()    // dubladorId -> { nome?, obras: {} }
  const porAtor = new Map()        // atorId -> { nome, obras: {} }
  const noDublador = (id) => {
    if (!porDublador.has(id)) porDublador.set(id, { obras: {} })
    return porDublador.get(id)
  }

  for (const { ator, lista, anteriores = [] } of juntarEntradasDoMesmoAtor(entradas)) {
    const atorId = idDoAtorDublagem(ator?.id)
    if (!atorId) continue
    const atorLocal = ehIdLocal(atorId)
    const limpa = limparListaDublagem(lista, tipo)
    // ator sem dublador antes e sem dublador agora: nada a gravar (nem "apagar" o que não existe)
    if (!limpa.length && !anteriores.length) continue
    // o nome brasileiro do personagem (da ficha) vale também nos índices: página da pessoa e busca
    const personagemBr = textoDublagem(ator.personagemBr, 200)
    const personagem = personagemBr || textoDublagem(ator.personagem, 200)
    const chaveIndice = chaveIndiceDublagem(chave, atorId)

    // o ator só do Must Watch leva o nome e o personagem na obra (não há elenco do TMDB para lembrar)
    // e o do TMDB fora do elenco da obra (achado pelo nome): nome e foto, para o elenco da página
    // "só o personagem" (utils/pessoaLocal.js → ehIdDePersonagem): sem ator nenhum, só o personagem — sem `nome`
    const soPersonagem = ehIdDePersonagem(atorId)
    const doAtorLocal = soPersonagem
      ? { local: true, soPersonagem: true, ...(personagem ? { personagem } : {}) }
      : atorLocal
      ? { local: true, nome: textoDublagem(ator.nome, 120), ...(personagem ? { personagem } : {}) }
      : ator.foraDoElenco
        ? { foraDoElenco: true, nome: textoDublagem(ator.nome, 120), ...(ator.foto ? { foto: textoDublagem(ator.foto, 200) } : {}), ...(personagem ? { personagem } : {}) }
        : {}
    atores[String(atorId)] = limpa.length ? { lista: limpa, ...(personagemBr ? { personagem: personagemBr } : {}), ...doAtorLocal, atualizadoEm: agora } : deleteField()

    // sai do índice de quem deixou a lista (TMDB ou id local)
    const chaveDublador = (d) => (idValidoDublagem(d?.id) ? String(idValidoDublagem(d.id)) : (d?.local || (d?.nome ? idLocalDe(d.nome) : null)))
    const idsNovos = new Set(limpa.map(chaveDublador).filter(Boolean))
    const idsAnteriores = new Set(anteriores.map(chaveDublador).filter(Boolean))
    for (const d of anteriores) {
      const idAnterior = chaveDublador(d)
      if (idAnterior && !idsNovos.has(idAnterior)) noDublador(idAnterior).obras[chaveIndice] = deleteField()
    }
    // entra/atualiza no índice de cada dublador (com ou sem TMDB)
    for (const d of limpa) {
      const idIndice = chaveDublador(d)
      if (!idIndice) continue
      const alvo = noDublador(idIndice)
      alvo.nome = d.nome
      // a foto do dublador vai UMA vez no documento (não em cada obra: utils/indiceCompacto.js)
      if (d.foto) alvo.foto = d.foto
      alvo.obras[chaveIndice] = entradaParaGravar({
        ...dadosObra,
        atorId,
        atorNome: soPersonagem ? '' : String(nomeDoAtor(ator)).slice(0, 120), // 朝倉あき → "Aki Asakura" quando o TMDB tem
        atorFoto: textoDublagem(ator.foto, 300),
        // a página do dublador mostra o papel DELE (Saldeath), não o do ator (Zoro)
        personagem: d.papel || personagem,
        // e o rosto do personagem (a imagem da tabela da wiki, copiada para o nosso Storage)
        personagemImagem: d.imagem,
        imagensPorPapel: d.imagensPorPapel,
        // nomes, para a página de cada estúdio: os por temporada e os das versões em que ele
        // está (Double Sound E Delart, para quem dubla na 2ª e na 3ª dublagem)
        ...estudiosNoIndice(d),
        temporadas: d.temporadas,
        observacao: d.observacao,
        origem: d.origem,
        // numa redublagem, o ano dela (o "Mais recente" da ficha do dublador); vazio não é gravado
        anoDublagem: anoDaDublagem(d.versoes, versoesComAno, dadosObra.ano),
        atualizadoEm: agora,
        // só quando o par é novo: a gravação é com merge, então editar depois mantém a data
        // original — é ela que diz "título novo com a voz de…" para quem segue o dublador
        ...(idsAnteriores.has(idIndice) ? {} : { adicionadoEm: agora }),
      }, deleteField) // vazio não é gravado (e apaga o valor antigo)
    }
    // índice do ator (a página dele): o ator só do Must Watch não tem página
    if (atorLocal) continue
    porAtor.set(atorId, {
      nome: String(ator.nome || '').slice(0, 120),
      obras: {
        [String(chave)]: limpa.length
          ? { ...dadosObra, personagem, lista: limpa, atualizadoEm: agora }
          : deleteField(),
      },
    })
  }

  // monta as gravações: cada documento aparece uma única vez
  const gravacoes = []
  /*
   * ATENÇÃO: nunca mandar um mapa VAZIO. No Firestore, set com merge trata `campo: {}` como valor
   * e TROCA o campo inteiro por um mapa vazio. Foi assim que, em 27/10, quem entrava só como voz
   * adicional numa importação perdeu o índice inteiro (`obras: {}`), e tirar uma voz adicional na
   * aba apagaria os atores da obra (`atores: {}`). Só vai o mapa que tem chave.
   */
  const comChaves = (mapa) => Boolean(mapa) && typeof mapa === 'object' && Object.keys(mapa).length > 0
  const docObra = { chave: String(chave) }
  if (comChaves(atores)) docObra.atores = atores
  /*
   * "Por identificar" (a wiki ainda não sabe quem dubla): porIdentificar: { [atorId]: true }. A
   * importação marca (extras.porIdentificar: [atorId]); quem ganha dublador sai da marca.
   */
  const marcas = {}
  for (const id of Array.isArray(extras.porIdentificar) ? extras.porIdentificar.slice(0, 200) : []) {
    const atorId = idDoAtorDublagem(id)
    if (atorId && !atores[String(atorId)]?.lista?.length) marcas[String(atorId)] = true
  }
  for (const [id, v] of Object.entries(atores)) if (v?.lista?.length) marcas[id] = deleteField()
  if (comChaves(marcas)) docObra.porIdentificar = marcas
  if (extras.fonte?.url) {
    docObra.fonte = limparFonte({ ...extras.fonte, anoObra: extras.fonte.anoObra || obra?.ano }, agora)
  }
  // ficha da dublagem da obra: só os campos preenchidos; os que já existem e não vieram ficam
  // ficha da dublagem (uma versão por estúdio); importação só grava se trouxe algo
  const fichaNova = normalizarFicha(extras.ficha)
  if (fichaNova.versoes.length) docObra.ficha = fichaNova
  // vozes adicionais (utils/vozesAdicionais.js): a lista já somada às que estavam; troca a anterior.
  // Na página de cada dublador, a obra entra em dubladores/{id}.vozesAdicionais (fora de `obras`,
  // que as rotinas do servidor leem como "dublou o ator X"); quem saiu da lista sai de lá também.
  if (Array.isArray(extras.vozesAdicionais)) {
    const novas = limparVozes(extras.vozesAdicionais)
    docObra.vozesAdicionais = novas
    const idDaVoz = (v) => (v.id ? String(v.id) : v.local)
    const ficam = new Set(novas.map(pessoaDaVoz))
    const vozesDe = (id) => {
      const alvo = noDublador(id)
      alvo.vozes ||= {}
      return alvo
    }
    for (const v of limparVozes(extras.vozesAntes)) {
      if (!ficam.has(pessoaDaVoz(v))) vozesDe(idDaVoz(v)).vozes[String(chave)] = deleteField()
    }
    // sem os dados da obra (título) não regrava as que ficam: só tira quem saiu
    for (const v of dadosObra.titulo ? novas : []) {
      const alvo = vozesDe(idDaVoz(v))
      alvo.nome ||= v.nome
      if (v.foto && !alvo.foto) alvo.foto = v.foto
      alvo.vozes[String(chave)] = Object.fromEntries(Object.entries({ ...dadosObra, estudio: v.estudio, atualizadoEm: agora })
        .filter(([, valor]) => valor !== null && valor !== undefined && valor !== ''))
    }
  }
  // 'automatica' (importação sozinha) ou 'conferida' (com a prévia, ou marcada na aba Elenco)
  if (REVISOES.includes(extras.revisao)) docObra.revisao = { status: extras.revisao, em: agora }
  if (extras.autoImport?.status) {
    docObra.autoImport = {
      status: String(extras.autoImport.status),
      pagina: textoDublagem(extras.autoImport.pagina, 300),
      em: agora,
    }
  }
  // o DubLanet estava fora do ar: a obra entra na fila "Completar com o DubLanet" (true) ou sai dela (false)
  if (typeof extras.faltaDublanet === 'boolean') docObra.faltaDublanet = extras.faltaDublanet ? true : deleteField()
  // quando as vozes da obra mudaram (dez/2026): a passada de domingo das fotos da wiki só relê as obras alteradas
  // desde a última (scripts/copiarFotosWiki.cjs); sem isso, ela lia todas as dublagens toda semana
  if (docObra.atores || docObra.vozesAdicionais) docObra.alteradaEm = agora
  gravacoes.push([`dublagens/${chave}`, docObra])
  for (const [id, dados] of porDublador) {
    const valor = {}
    if (comChaves(dados.obras)) valor.obras = dados.obras
    if (comChaves(dados.vozes)) valor.vozesAdicionais = dados.vozes
    if (dados.nome) Object.assign(valor, { id: /^\d+$/.test(String(id)) ? Number(id) : id, nome: dados.nome })
    if (dados.foto) valor.foto = dados.foto
    if (comChaves(valor)) gravacoes.push([`dubladores/${id}`, valor])
  }
  for (const [id, dados] of porAtor) {
    if (comChaves(dados.obras)) gravacoes.push([`atoresDublados/${id}`, { id, nome: dados.nome, obras: dados.obras }])
  }
  // índice leve das pessoas sem TMDB (busca): só o nome; a foto vem do complemento
  const locais = {}
  for (const [id, dados] of porDublador) {
    if (String(id).startsWith('mw-') && dados.nome) locais[id] = { n: String(dados.nome).slice(0, 120) }
  }
  if (Object.keys(locais).length) {
    gravacoes.push(['indices/pessoasLocais', { pessoas: locais, atualizadoEm: agora }])
  }
  return { gravacoes, locais }
}
