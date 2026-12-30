import { firebaseConfigurado, obterContextoFirestore } from './base.js'
import { dubladorExpandido } from '@/utils/indiceCompacto'
import { PREFIXO_FOTO_WIKI } from '@/utils/fotoDaWiki'
import { lerResumoEstudio } from '@/utils/resumoEstudio'
import { limparNomeEstudio, nomesAntigosLimpos, slugEstudio } from '@/utils/nomeEstudio'
import { moverParaMidia } from '@/utils/estudioFalso'
import { aplicarNoIndiceEstudios, entradaDoEstudio, lerApelidosEstudios, lerEpocasEstudios, lerIndiceEstudios } from '@/utils/indiceEstudios'
import { planoDeLotes, tamanhoAproximado } from '@/utils/lotesGravacao'
import { lerPartesDoEstudioPelaBorda } from '@/services/borda'
import { lerIndiceAberto } from './indicesAbertos.js'

/*
 * Firebase — estúdios de dublagem (estudios/{slug}).
 */
/* ------------------------------------------------------------------
 * Estúdios de dublagem — lista compartilhada: estudios/{slug} = { nome }
 * O slug como id evita duplicados ("Dublavídeo" e "dublavideo" viram o mesmo).
 * ------------------------------------------------------------------ */

/*
 * Cadastro do estúdio: estudios/{slug}
 *   { nome, descricao?, fundacao?, encerramento?, localizacao?, fundadores?,
 *     situacao? ('ativo' | 'encerrado'), logo? (link), site?, fonte? { titulo, url },
 *     desativado?, atualizadoEm }
 * Os campos de texto ficam vazios quando não há dado.
 */
const CAMPOS_ESTUDIO = { descricao: 5000, fundacao: 80, encerramento: 80, localizacao: 160, fundadores: 300, logo: 500, site: 300 }

function lerCadastroEstudio(id, dados) {
  const saida = { id, nome: limparNomeEstudio(dados?.nome) || id, desativado: dados?.desativado === true }
  for (const campo of Object.keys(CAMPOS_ESTUDIO)) saida[campo] = String(dados?.[campo] || '')
  // descrições puxadas antes da correção (services/dublagemWiki/perfis.js → lerAbertura) com a aba
  // da wiki colada no fim ("…no país. |-|Produções="): a tela já mostra sem
  saida.descricao = saida.descricao.split('|-|')[0].trim()
  // os nomes que o estúdio já teve (renomeado ou juntado: "antes: Wan Macher" na página)
  // com o período opcional: "Tecnisom (1980–1995)" (utils/nomeEstudio.js → nomesAntigosLimpos)
  saida.nomesAntigos = nomesAntigosLimpos(Array.isArray(dados?.nomesAntigos) ? dados.nomesAntigos : [])
  saida.situacao = dados?.situacao === 'encerrado' ? 'encerrado' : 'ativo'
  saida.fonte = dados?.fonte?.url ? { titulo: String(dados.fonte.titulo || ''), url: String(dados.fonte.url) } : null
  return saida
}

function limparDadosEstudio(dados) {
  const saida = {}
  for (const [campo, limite] of Object.entries(CAMPOS_ESTUDIO)) {
    saida[campo] = String(dados?.[campo] || '').trim().slice(0, limite)
  }
  // editados no modal (um por linha); quem não manda o campo não mexe nos nomes
  if (dados?.nomesAntigos !== undefined) saida.nomesAntigos = nomesAntigosLimpos(dados.nomesAntigos)
  saida.situacao = dados?.situacao === 'encerrado' ? 'encerrado' : 'ativo'
  saida.fonte = dados?.fonte?.url
    ? { titulo: String(dados.fonte.titulo || '').slice(0, 300), url: String(dados.fonte.url).slice(0, 500) }
    : null
  return saida
}

/*
 * A lista de estúdios: indices/estudios (utils/indiceEstudios.js), aberto a todos desde 30/12/2026 e lido
 * pela cópia de 1 hora da borda (lerIndiceAberto; o admin lê direto do banco). Antes as regras só o abriam
 * para quem tinha acesso: o visitante da /estudios (e cada visita do Google) caía na coleção inteira, ~250
 * leituras. A coleção agora só é lida se o índice não existir; erro na leitura não cai nela.
 */
export async function carregarEstudiosFirebase() {
  if (!firebaseConfigurado) return []

  const contexto = await obterContextoFirestore()
  if (!contexto) return []

  const { collection, getDocs } = contexto.firestore
  // erro na leitura sobe: o store guarda a lista que já tinha (não grava uma vazia por 1 dia)
  const indice = await lerIndiceAberto('estudios')
  const doIndice = indice ? lerIndiceEstudios(indice) : []
  // os apelidos (estúdio que mudou de nome ou foi juntado) e as épocas vão junto da lista, na mesma leitura
  if (doIndice.length) return Object.assign(doIndice, { apelidos: lerApelidosEstudios(indice), epocas: lerEpocasEstudios(indice) })

  const snapshot = await getDocs(collection(contexto.db, 'estudios'))
  // nomes com lixo de importação viram o nome certo; duplicados pelo slug somem
  const porId = new Map()
  for (const item of snapshot.docs) {
    const dados = item.data() || {}
    const nome = limparNomeEstudio(dados.nome)
    const id = slugEstudio(nome)
    if (!id) continue
    // dados leves para a tela /estudios (mesma leitura, sem custo extra)
    const entrada = {
      id, nome, desativado: dados.desativado === true,
      logo: String(dados.logo || ''),
      localizacao: String(dados.localizacao || ''),
      fundacao: String(dados.fundacao || ''),
      situacao: dados.situacao === 'encerrado' ? 'encerrado' : 'ativo',
    }
    const anterior = porId.get(id)
    if (!anterior || (anterior.desativado && !entrada.desativado)) porId.set(id, entrada)
  }
  return [...porId.values()].filter((e) => !e.desativado)
}



/*
 * Página do estúdio: cadastro (estudios/{slug}) + partes do resumo (estudiosObras/{slug}/partes),
 * 1 + N leituras (N = 1 na maioria; estúdios grandes são divididos para caber no limite de 1 MB).
 * O resumo é mantido pelo servidor a cada gravação de dublador (functions/vinculos.js);
 * sem resumo, o estúdio ainda não tem nenhum título.
 *   { nome, estudo (cadastro), obras: [...], dubladores: [{ id|local, nome, obras: [chave], papeis }], equipe, marcantes, desativado }
 */
export async function carregarObrasDoEstudioFirebase(estudio) {
  const vazio = () => ({ nome: limparNomeEstudio(estudio), estudo: null, obras: [], dubladores: [], equipe: { direcao: [], traducao: [] }, marcantes: [], desativado: false })
  if (!firebaseConfigurado || !estudio) return vazio()

  const contexto = await obterContextoFirestore()
  if (!contexto) return vazio()

  const { doc, getDoc, collection, getDocs } = contexto.firestore
  const nomeBase = limparNomeEstudio(estudio)
  const alvo = slugEstudio(nomeBase || estudio)
  if (!alvo) return { ...vazio(), nome: null }

  // o resumo (página aberta): pela borda (1 h) e, sem ela, as leituras das partes (services/borda.js)
  const lerResumo = async (slug) => {
    const daBorda = await lerPartesDoEstudioPelaBorda(slug)
    if (daBorda) return lerResumoEstudio(daBorda)
    const snap = await getDocs(collection(contexto.db, 'estudiosObras', slug, 'partes'))
    return lerResumoEstudio(snap.docs.map((d) => d.data()))
  }
  const lerCadastro = (id) => getDoc(doc(contexto.db, 'estudios', id)).then((snap) => (snap.exists() ? snap.data() || null : null)).catch(() => null)
  let [cadastro, resumoDoLink] = await Promise.all([
    // o cadastro é complementar: sem ele a página continua
    lerCadastro(alvo),
    lerResumo(alvo),
  ])
  // link do nome antigo (renomeado ou juntado: aliasDe) → o estúdio atual
  if (cadastro?.desativado === true && cadastro?.aliasDe && String(cadastro.aliasDe) !== alvo) {
    cadastro = (await lerCadastro(String(cadastro.aliasDe))) || { nome: String(cadastro.aliasDe) }
    resumoDoLink = null
  }

  // cadastro com nome de outro slug (link antigo): o resumo é o do nome atual
  const nomeAlvo = limparNomeEstudio(cadastro?.nome) || nomeBase || estudio
  const alvoFinal = slugEstudio(nomeAlvo) || alvo
  const resumo = alvoFinal === alvo ? resumoDoLink : (await lerResumo(alvoFinal)) || resumoDoLink

  const nome = limparNomeEstudio(cadastro?.nome) || limparNomeEstudio(resumo?.nome) || nomeAlvo || null
  return {
    nome,
    estudo: lerCadastroEstudio(alvoFinal, { ...(cadastro || {}), nome: cadastro?.nome || nome }),
    obras: resumo?.obras || [],
    dubladores: resumo?.dubladores || [],
    equipe: resumo?.equipe || { direcao: [], traducao: [] },
    marcantes: resumo?.marcantes || [],
    desativado: cadastro?.desativado === true,
  }
}

/*
 * O admin mudou estúdios: o índice da lista acompanha na hora (1 leitura + 1 gravação, numa
 * transação). Sem índice ainda, nada — a rotina de domingo cria. Falhar não desfaz a mudança:
 * o domingo acerta.
 */
async function sincronizarIndiceEstudios(contexto, mudancas) {
  try {
    const { doc, runTransaction } = contexto.firestore
    const ref = doc(contexto.db, 'indices', 'estudios')
    await runTransaction(contexto.db, async (t) => {
      const snap = await t.get(ref)
      if (snap.exists()) t.set(ref, aplicarNoIndiceEstudios(snap.data(), mudancas, Date.now()))
    })
  } catch (erro) {
    console.warn('[Must Watch] Índice de estúdios fica para o domingo:', erro?.message || erro)
  }
}

export async function definirEstudioDesativadoFirebase(id, nome, desativado) {
  if (!firebaseConfigurado || !id) return false
  const contexto = await obterContextoFirestore()
  if (!contexto) return false
  const { doc, setDoc } = contexto.firestore
  await setDoc(doc(contexto.db, 'estudios', String(id)), {
    nome: limparNomeEstudio(nome) || String(nome || id).slice(0, 120),
    desativado: Boolean(desativado),
    atualizadoEm: Date.now(),
  }, { merge: true })
  await sincronizarIndiceEstudios(contexto, [desativado
    ? { id: String(id), remover: true }
    : { id: String(id), nome: limparNomeEstudio(nome) || String(id) }])
  return true
}

export async function renomearEstudioFirebase(idAtual, nomeAtual, novoNome) {
  if (!firebaseConfigurado || !idAtual || !novoNome) return null
  const contexto = await obterContextoFirestore()
  if (!contexto) return null

  const { doc, setDoc } = contexto.firestore
  const nomeAnterior = limparNomeEstudio(nomeAtual)
  const nomeNovo = limparNomeEstudio(novoNome)
  const novoId = slugEstudio(nomeNovo)
  if (!nomeAnterior || !nomeNovo || !novoId) return null
  if (novoId === String(idAtual)) {
    await setDoc(doc(contexto.db, 'estudios', novoId), { nome: nomeNovo, atualizadoEm: Date.now() }, { merge: true })
    await sincronizarIndiceEstudios(contexto, [{ id: novoId, nome: nomeNovo }])
    return { id: novoId, nome: nomeNovo }
  }

  await trocarEstudioNasDublagens(contexto, slugEstudio(nomeAnterior), nomeNovo)

  await setDoc(doc(contexto.db, 'estudios', novoId), { nome: nomeNovo, desativado: false, nomesAntigos: contexto.firestore.arrayUnion(nomeAnterior), criadoEm: Date.now(), atualizadoEm: Date.now() }, { merge: true })
  // O documento antigo permanece como alias desativado (as regras do app não permitem excluir estúdios) e APONTA
  // para o novo: a importação grava o nome atual e a página do estúdio mostra "antes: …" (utils/indiceEstudios.js)
  await setDoc(doc(contexto.db, 'estudios', String(idAtual)), { nome: nomeAnterior, desativado: true, aliasDe: novoId, atualizadoEm: Date.now() }, { merge: true })
  await sincronizarIndiceEstudios(contexto, [{ id: String(idAtual), remover: true }, { id: novoId, nome: nomeNovo }, { apelido: { de: String(idAtual), para: novoId, nome: nomeAnterior } }])

  return { id: novoId, nome: nomeNovo }
}


export async function salvarEstudioFirebase(nome) {
  const limpo = limparNomeEstudio(nome)
  const id = slugEstudio(limpo)
  if (!firebaseConfigurado || !id) return null

  const contexto = await obterContextoFirestore()
  if (!contexto) return null

  const { doc, setDoc } = contexto.firestore
  await setDoc(doc(contexto.db, 'estudios', id), { nome: limpo, criadoEm: Date.now() }, { merge: true })
  await sincronizarIndiceEstudios(contexto, [{ id, nome: limpo }])
  return { id, nome: limpo }
}

/*
 * Estúdios com o logo ainda na Dublagem Wiki (Admin → Sistema → Imagens da Dublagem Wiki): consulta
 * pelo começo do link, então só os que faltam copiar contam leitura. Inclui os desativados.
 */
export async function carregarEstudiosComLogoDaWikiFirebase() {
  if (!firebaseConfigurado) return []
  const contexto = await obterContextoFirestore()
  if (!contexto) return []
  const { collection, getDocs, query, where } = contexto.firestore
  const snap = await getDocs(query(
    collection(contexto.db, 'estudios'),
    where('logo', '>=', PREFIXO_FOTO_WIKI),
    where('logo', '<', `${PREFIXO_FOTO_WIKI}\uf8ff`),
  ))
  return snap.docs.map((d) => {
    const dados = d.data() || {}
    return { id: d.id, nome: limparNomeEstudio(dados.nome) || d.id, logo: String(dados.logo || ''), desativado: dados.desativado === true }
  })
}

/*
 * Troca SÓ o logo (a migração das imagens da wiki): sem passar pela edição completa, que
 * renomearia um estúdio antigo cujo id não bate com o slug do nome. O índice acompanha.
 */
export async function definirLogoEstudioFirebase(estudio, logo) {
  if (!firebaseConfigurado || !estudio?.id) return false
  const contexto = await obterContextoFirestore()
  if (!contexto) return false
  const { doc, setDoc } = contexto.firestore
  await setDoc(doc(contexto.db, 'estudios', String(estudio.id)), { logo: String(logo || '').slice(0, 500), atualizadoEm: Date.now() }, { merge: true })
  if (!estudio.desativado) await sincronizarIndiceEstudios(contexto, [{ id: String(estudio.id), nome: estudio.nome, logo }])
  return true
}

/*
 * Edição completa (admin): troca de nome (renomeia nas dublagens se o slug mudar)
 * + dados do cadastro. Devolve o cadastro salvo.
 */
export async function salvarDadosEstudioFirebase(idAtual, dados) {
  const nomeNovo = limparNomeEstudio(dados?.nome)
  if (!firebaseConfigurado || !idAtual || !nomeNovo) return null
  const contexto = await obterContextoFirestore()
  if (!contexto) return null

  const { doc, getDoc, setDoc } = contexto.firestore
  const refAtual = doc(contexto.db, 'estudios', String(idAtual))
  const snap = await getDoc(refAtual)
  const anterior = snap.exists() ? snap.data() || {} : {}

  let id = String(idAtual)
  if (slugEstudio(nomeNovo) !== id) {
    const renomeado = await renomearEstudioFirebase(id, limparNomeEstudio(anterior.nome) || id, nomeNovo)
    if (!renomeado) return null
    id = renomeado.id
  }

  const limpos = limparDadosEstudio(dados)
  const registro = { ...limpos, nome: nomeNovo, desativado: anterior.desativado === true, atualizadoEm: Date.now() }
  if (!snap.exists() || id !== String(idAtual)) registro.criadoEm = anterior.criadoEm || Date.now()
  await setDoc(doc(contexto.db, 'estudios', id), registro, { merge: true })
  if (!registro.desativado) {
    const e = entradaDoEstudio(registro)
    // os nomes antigos levam as épocas para o índice ("Tecnisom (hoje Delart) · 1971–1984" no título)
    if (e) await sincronizarIndiceEstudios(contexto, [{ ...e, id, ...(registro.nomesAntigos !== undefined ? { nomesAntigos: registro.nomesAntigos } : {}) }])
  }
  return lerCadastroEstudio(id, registro)
}

/*
 * Troca o estúdio "alvo" (slug) por "nomeNovo" dentro das dublagens: listas em
 * dublagens/{obra} e índice reverso dubladores/{id}. Com `chaves`, só nessas obras.
 * Lê só o que pertence ao estúdio — os pares (obra, dublador) do resumo da página do estúdio
 * (estudiosObras/{slug}/partes → pares; a coleção vinculos parou de ser gravada em 26/11/2026).
 * O resumo é refeito do zero pela rotina de domingo; o servidor atualiza os resumos dos dois
 * estúdios logo depois da troca (espelharVinculos).
 * Gravação (lição de 25/11/2026: o lote passou de 18 MB e o Firestore recusou):
 *   - no índice do dublador, só os campos que mudam (obras.<chave>.estudio / .estudios, por
 *     FieldPath): o documento continua compacto e cada gravação é pequena;
 *   - lotes de até 400 gravações E ~8 MB (planoDeLotes, utils/lotesGravacao.js).
 * Devolve as chaves das obras alteradas.
 */
/*
 * nomeNovo '' (22/12/2026, "Consertar estúdios"): o nome SAI (não era estúdio) — o estúdio vira o outro que a voz tinha,
 * ou nenhum. naVersao(v): como fica a versão da ficha que tinha o nome (sem ela: o estúdio vira o nome novo); a ficha
 * também é regravada (antes, juntar/transferir deixava o nome antigo na ficha).
 */
async function trocarEstudioNasDublagens(contexto, alvo, nomeNovo, chaves = null, { naVersao = null } = {}) {
  const { collection, getDocs, query, where, documentId, doc, writeBatch } = contexto.firestore
  const permitida = (chave) => !chaves || chaves.has(String(chave))
  const ehAlvo = (nome) => Boolean(nome) && slugEstudio(limparNomeEstudio(nome)) === alvo
  const atualizacoes = new Map()
  const obrasAlteradas = new Set()
  const juntar = (colecao, docId, dados) => {
    const chave = `${colecao}/${docId}`
    const atual = atualizacoes.get(chave)
    if (!atual) atualizacoes.set(chave, [doc(contexto.db, colecao, String(docId)), dados])
    else atual[1] = { ...atual[1], ...dados }
  }

  // só os documentos que têm o estúdio (em vez de ler as duas coleções inteiras): os pares do resumo
  const partes = await getDocs(collection(contexto.db, 'estudiosObras', alvo, 'partes')).catch(() => ({ docs: [] }))
  const pares = partes.docs.flatMap((p) => Object.values(p.data()?.pares || {}))
  const idsDubladores = new Set()
  const chavesObras = new Set()
  for (const par of pares) {
    if (!par?.o || !par?.d || !permitida(par.o)) continue
    idsDubladores.add(String(par.d))
    chavesObras.add(String(par.o))
  }
  const lerPorIds = async (colecao, ids) => {
    const lista = [...ids]
    const docs = []
    for (let i = 0; i < lista.length; i += 30) {
      const snap = await getDocs(query(collection(contexto.db, colecao), where(documentId(), 'in', lista.slice(i, i + 30))))
      docs.push(...snap.docs)
    }
    return { docs }
  }
  const [dubladores, dublagens] = await Promise.all([
    lerPorIds('dubladores', idsDubladores),
    lerPorIds('dublagens', chavesObras),
  ])
  // o índice dividido em partes vem com as obras delas (indiceDoDublador.js), e a gravação vai para o
  // documento onde cada entrada mora (o principal ou a parte: utils/indiceCompacto.js → agruparPorDocumento)
  const { docsComPartes } = await import('./indiceDoDublador.js')
  const { agruparPorDocumento, partesDoIndice } = await import('@/utils/indiceCompacto')
  dubladores.docs = await docsComPartes(contexto, dubladores.docs)

  const { FieldPath, deleteField } = contexto.firestore
  // a lista de estúdios sem o alvo (com o nome novo no lugar, se há) e o principal: o novo, ou o que sobrou
  const listaNova = (lista = []) => {
    const nomes = lista.map((n) => (ehAlvo(n) ? nomeNovo : n)).filter(Boolean)
    return nomes.filter((n, i) => nomes.findIndex((x) => slugEstudio(limparNomeEstudio(x)) === slugEstudio(limparNomeEstudio(n))) === i)
  }
  const principalNovo = (estudios = []) => nomeNovo || listaNova(estudios)[0] || ''
  const camposDosDubladores = [] // [ref, [FieldPath, valor, FieldPath, valor…]]: só o que muda
  for (const snap of dubladores.docs) {
    const obras = dubladorExpandido(snap.data() || {})?.obras // a forma de sempre (o que a compactação tirou volta)
    if (!obras || typeof obras !== 'object') continue
    const mudancas = [] // [{ chaveIndice, campos }]
    for (const [chave, obra] of Object.entries(obras)) {
      const nosEstudios = Array.isArray(obra?.estudios) && obra.estudios.some(ehAlvo)
      if ((!ehAlvo(obra?.estudio) && !nosEstudios) || !permitida(obra.chave)) continue
      const campos = []
      if (ehAlvo(obra?.estudio)) campos.push(new FieldPath('obras', chave, 'estudio'), principalNovo(obra.estudios) || deleteField())
      if (nosEstudios) {
        const lista = listaNova(obra.estudios)
        campos.push(new FieldPath('obras', chave, 'estudios'), lista.length > 1 ? lista : deleteField())
      }
      mudancas.push({ chaveIndice: chave, campos })
    }
    for (const [caminho, itens] of agruparPorDocumento(snap.id, mudancas, partesDoIndice(snap.data()))) {
      camposDosDubladores.push([doc(contexto.db, ...caminho.split('/')), itens.flatMap((m) => m.campos)])
    }
  }

  for (const snap of dublagens.docs) {
    const dados = snap.data() || {}
    const chaveObra = String(dados.chave || snap.id)
    if (!permitida(chaveObra)) continue
    // a ficha: a versão com o nome (o estúdio novo, ou o que naVersao disser)
    const versoes = Array.isArray(dados.ficha?.versoes) ? dados.ficha.versoes : []
    if (versoes.some((v) => ehAlvo(v?.estudio))) {
      const novas = versoes.map((v) => (!ehAlvo(v?.estudio) ? v : naVersao ? naVersao(v) : { ...v, estudio: nomeNovo }))
      juntar('dublagens', snap.id, { ficha: { ...dados.ficha, versoes: novas } })
      obrasAlteradas.add(chaveObra)
    }
    const atores = dados.atores && typeof dados.atores === 'object' ? dados.atores : null
    if (!atores) continue
    const novosAtores = { ...atores }
    let mudou = false
    for (const [atorId, valor] of Object.entries(atores)) {
      const lista = Array.isArray(valor?.lista) ? valor.lista : null
      const tem = (d) => ehAlvo(d?.estudio) || (d?.estudios || []).some((e) => ehAlvo(e?.nome))
      if (!lista?.some(tem)) continue
      novosAtores[atorId] = {
        ...valor,
        lista: lista.map((d) => {
          if (!tem(d)) return d
          const estudios = d.estudios ? d.estudios.map((e) => (ehAlvo(e?.nome) ? { ...e, nome: nomeNovo } : e)).filter((e) => e?.nome) : null
          return {
            ...d,
            estudio: ehAlvo(d.estudio) ? (nomeNovo || estudios?.[0]?.nome || '') : d.estudio,
            ...(d.estudios ? { estudios: estudios.length ? estudios : null } : {}),
          }
        }),
      }
      mudou = true
    }
    if (mudou) {
      juntar('dublagens', snap.id, { atores: novosAtores })
      obrasAlteradas.add(chaveObra)
    }
  }

  const gravacoes = [
    ...camposDosDubladores.map(([ref, campos]) => ({ ref, campos, tamanho: tamanhoAproximado(campos.filter((_, i) => i % 2)) })),
    ...[...atualizacoes.values()].map(([ref, dados]) => ({ ref, dados, tamanho: tamanhoAproximado(dados) })),
  ]
  for (const lote of planoDeLotes(gravacoes)) {
    const batch = writeBatch(contexto.db)
    for (const g of lote) {
      if (g.campos) batch.update(g.ref, ...g.campos)
      else batch.set(g.ref, g.dados, { merge: true })
    }
    await batch.commit()
  }
  return [...obrasAlteradas]
}

/*
 * "Consertar estúdios" (22/12/2026, components/admin/ModalConsertarEstudios.vue): o nome que não é estúdio (rótulo,
 * canal, título de filme: utils/estudioFalso.js) sai das obras — das vozes, do índice dos dubladores e da ficha — e a
 * página falsa é desativada. acao: 'midia' (o nome vai para a mídia da versão) ou 'tirar' (sai da versão).
 * As obras são as do resumo do estúdio (estudiosObras/{id}/partes). → { obras: [chave] } ou null
 */
export async function limparEstudioFalsoFirebase(origemId, origemNome, { acao = 'midia' } = {}) {
  if (!firebaseConfigurado || !origemId) return null
  const contexto = await obterContextoFirestore()
  if (!contexto) return null
  const { doc, setDoc } = contexto.firestore
  const naVersao = acao === 'midia' ? moverParaMidia : (v) => ({ ...v, estudio: '' })
  const obras = await trocarEstudioNasDublagens(contexto, String(origemId), '', null, { naVersao })
  await setDoc(doc(contexto.db, 'estudios', String(origemId)), {
    nome: limparNomeEstudio(origemNome) || String(origemId), desativado: true, naoEhEstudio: true, atualizadoEm: Date.now(),
  }, { merge: true })
  await sincronizarIndiceEstudios(contexto, [{ id: String(origemId), remover: true }])
  return { obras }
}

/*
 * Passa dublagens de um estúdio para outro (ex.: duplicado, nome errado).
 * chaves: obras a transferir (null = todas). desativarOrigem: some do seletor.
 * Devolve { obras: [chave] } ou null.
 */
/*
 * mudouDeNome (30/12/2026): a origem é o MESMO estúdio com o nome antigo (Tecnisom → Delart). Cada versão da ficha
 * guarda o nome com que foi creditada (utils/fichaDublagem.js → versaoComNomeDaEpoca: "Tecnisom (hoje Delart)") e o
 * nome entra em "Nomes anteriores" do destino. Sem ele (nome errado ou duplicado): o nome some de vez.
 */
export async function transferirDublagensEstudioFirebase(origemId, origemNome, destinoNome, { chaves = null, desativarOrigem = false, mudouDeNome = false } = {}) {
  const destino = limparNomeEstudio(destinoNome)
  const destinoId = slugEstudio(destino)
  if (!firebaseConfigurado || !origemId || !destinoId || destinoId === String(origemId)) return null
  const contexto = await obterContextoFirestore()
  if (!contexto) return null
  const { doc, setDoc } = contexto.firestore

  const { versaoComNomeDaEpoca } = await import('@/utils/fichaDublagem')
  const naVersao = mudouDeNome ? (v) => versaoComNomeDaEpoca(v, destino) : null
  const obras = await trocarEstudioNasDublagens(contexto, String(origemId), destino, chaves ? new Set(chaves.map(String)) : null, { naVersao })
  // o destino passa a existir na lista (sem apagar dados que ele já tenha)
  await setDoc(doc(contexto.db, 'estudios', destinoId), {
    nome: destino, atualizadoEm: Date.now(),
    // "Nomes anteriores" só de quem mudou de nome (o nome errado ou duplicado não é história do estúdio)
    ...(desativarOrigem && mudouDeNome ? { nomesAntigos: contexto.firestore.arrayUnion(limparNomeEstudio(origemNome) || String(origemId)) } : {}),
  }, { merge: true })
  if (desativarOrigem) {
    // a origem aponta para o destino (aliasDe): a próxima importação com o nome antigo grava o do destino
    await setDoc(doc(contexto.db, 'estudios', String(origemId)), {
      nome: limparNomeEstudio(origemNome) || String(origemId), desativado: true, aliasDe: destinoId, atualizadoEm: Date.now(),
    }, { merge: true })
  }
  await sincronizarIndiceEstudios(contexto, [
    { id: destinoId, nome: destino },
    ...(desativarOrigem ? [{ id: String(origemId), remover: true }, { apelido: { de: String(origemId), para: destinoId, nome: limparNomeEstudio(origemNome) || String(origemId) } }] : []),
  ])
  return { obras, destino: { id: destinoId, nome: destino } }
}
