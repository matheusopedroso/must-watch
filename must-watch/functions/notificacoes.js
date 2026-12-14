/*
 * Aviso de episódio novo no celular (etapa 2 dos Avisos; a etapa 1 é dentro do app).
 *
 * Como funciona, e por que é barato:
 *   - Só quem LIGOU as notificações tem um documento em `avisosPush/{uid}`, com a lista
 *     enxuta do que acompanha. A rotina diária lê só esses — quem não ligou não custa nada.
 *   - As séries de todo mundo são juntadas num conjunto só: UMA consulta ao TMDB por série,
 *     não por pessoa. Mil pessoas acompanhando a mesma série = 1 consulta.
 *   - O que já foi avisado fica em `indices/avisosEnviados`: um documento, 1 leitura e
 *     1 gravação por dia, para o mesmo episódio não ser avisado duas vezes.
 *   - Os aparelhos ficam em `usuarios/{uid}/aparelhos/{token}`; token recusado pelo FCM
 *     é apagado na hora (aparelho trocado, app desinstalado).
 *
 * Dubladores seguidos (`dubladores` em avisosPush/{uid}): o documento de cada um é lido uma
 * vez por rodada, não por pessoa, e o que entrou nos últimos 2 dias (`adicionadoEm` no índice
 * reverso, gravado só quando o par dublador × título é novo) vira UM aviso por dublador:
 * "Nova dublagem: Duna (Paul)" ou "3 novas dublagens: Duna, Dark e mais 1".
 *
 * Último dia no streaming (`saindo` em avisosPush/{uid}): o próprio aparelho manda os títulos
 * das listas da pessoa que saem de um catálogo nos próximos 30 dias (src/services/saindoPush.js,
 * cruzado no aparelho com indices/saindoDoStreaming). A rotina só olha a data: o que sai HOJE vira
 * UM aviso por pessoa ("Último dia no catálogo: Netflix" ou "3 títulos das suas listas…").
 * Nenhuma consulta a mais: vem no mesmo documento que já é lido.
 *
 * Roda uma vez por dia, de manhã (horário de São Paulo) — nunca de madrugada.
 */
const { nomeGenerico } = require('./gerado/dublagem.cjs') // src/utils/nomeEpisodio.js
const TMDB_API = 'https://api.themoviedb.org/3'
const DOC_ENVIADOS = 'avisosEnviados'
const JANELA_DIAS = 2 // episódio que saiu hoje ou ontem (cobre uma falha isolada da rotina)
const MAX_SERIES_POR_RODADA = 400
const MAX_DUBLADORES_POR_RODADA = 200
const VALIDADE_ENVIADOS_MS = 30 * 86_400_000

const soData = (iso) => String(iso || '').slice(0, 10)

/* dias entre a data do episódio e hoje (0 = hoje, -1 = ontem); null se não der para saber */
function diasDesde(iso, agora) {
  const data = soData(iso)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return null
  const alvo = Date.UTC(+data.slice(0, 4), +data.slice(5, 7) - 1, +data.slice(8, 10))
  const hoje = new Date(agora)
  const hojeUtc = Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth(), hoje.getUTCDate())
  return Math.round((alvo - hojeUtc) / 86_400_000)
}

/*
 * Quem acompanha o quê → { series: Map<serieId, [{ uid, tipo, temporada }]> }
 * `tipo` é 'serie' (a série inteira) ou 'temporada' (só aquela). Pausadas ficam de fora.
 */
function juntarInteressados(docs) {
  const series = new Map()
  for (const doc of docs) {
    const d = doc.data() || {}
    if (d.ativo === false) continue
    const pausadas = new Set((d.pausadas || []).map(Number))
    for (const item of d.series || []) {
      const id = Number(item?.id || item)
      if (!id || pausadas.has(id)) continue
      const lista = series.get(id) || []
      lista.push({
        uid: doc.id,
        tipo: item?.temporada ? 'temporada' : 'serie',
        temporada: item?.temporada ? Number(item.temporada) : null,
        tipos: d.tipos || {},
      })
      series.set(id, lista)
    }
  }
  return series
}

/* quem segue cada dublador → Map<dubladorId, [uid]> (sem quem desligou o tipo "dublagem") */
function juntarSeguidores(docs) {
  const dubladores = new Map()
  for (const doc of docs) {
    const d = doc.data() || {}
    if (d.ativo === false || d.tipos?.dublagem === false) continue
    for (const id of new Set((d.dubladores || []).map(String).filter(Boolean))) {
      dubladores.set(id, [...(dubladores.get(id) || []), doc.id])
    }
  }
  return dubladores
}

/*
 * Os títulos que entraram nos últimos `janela` dias no índice do dublador (dubladores/{id}),
 * um por título, mais recentes primeiro — o mesmo critério de src/utils/avisos.js novasDublagens.
 */
function novasDoDublador(dados, agora, janela = JANELA_DIAS) {
  const limite = agora - janela * 86_400_000
  const porChave = new Map()
  for (const o of Object.values(dados?.obras && typeof dados.obras === 'object' ? dados.obras : {})) {
    const quando = Number(o?.adicionadoEm || 0)
    if (!o?.chave || !quando || quando < limite || quando > agora || porChave.has(o.chave)) continue
    porChave.set(o.chave, { chave: String(o.chave), titulo: String(o.titulo || ''), personagem: o.personagem || null, poster: o.poster || null, quando })
  }
  return [...porChave.values()].sort((a, b) => b.quando - a.quando)
}

/* o texto do aviso de um dublador (uma notificação por dublador, com todos os títulos novos) */
function mensagemDeDublagens(nome, novas) {
  const primeiro = novas[0]
  if (novas.length === 1) {
    return { titulo: nome, corpo: `Nova dublagem: ${primeiro.titulo}${primeiro.personagem ? ` (${primeiro.personagem})` : ''}` }
  }
  const nomes = novas.slice(0, 2).map((n) => n.titulo)
  const resto = novas.length - nomes.length
  return { titulo: nome, corpo: `${novas.length} novas dublagens: ${nomes.join(', ')}${resto ? ` e mais ${resto}` : ''}` }
}

/* ─── último dia no streaming ─────────────────────────────────────────────── */

const formatoDiaSp = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' })
/* o dia de hoje em São Paulo, "AAAA-MM-DD" (as datas de saída são do horário de Brasília) */
const hojeEmSp = (agora) => formatoDiaSp.format(new Date(agora))

/*
 * Quem tem título saindo HOJE → Map<uid, [{ c, t, s, p }]> (sem quem desligou o tipo "saindo")
 *   saindo em avisosPush/{uid}: [{ c: 'filme:1', t: título, d: último dia, s: 'Netflix', p: pôster }]
 */
function saidasDeHoje(docs, hoje) {
  const porUid = new Map()
  for (const doc of docs) {
    const d = doc.data() || {}
    if (d.ativo === false || d.tipos?.saindo === false || !Array.isArray(d.saindo)) continue
    const hojeSaem = d.saindo.filter((x) => x?.c && x.d === hoje)
    if (hojeSaem.length) porUid.set(doc.id, hojeSaem)
  }
  return porUid
}

/* o texto do aviso de uma pessoa (um só, com todos os títulos que saem hoje) */
function mensagemDeSaidas(lista) {
  const [primeiro] = lista
  if (lista.length === 1) return { titulo: primeiro.t || 'Último dia no streaming', corpo: `Último dia no catálogo: ${primeiro.s || 'streaming'}` }
  const nomes = lista.slice(0, 2).map((x) => x.t)
  const resto = lista.length - nomes.length
  return { titulo: 'Último dia no streaming', corpo: `${lista.length} títulos das suas listas saem hoje: ${nomes.join(', ')}${resto ? ` e mais ${resto}` : ''}` }
}

/* para onde o aviso leva: o título (um só) ou a Início, com a faixa "Saindo do streaming" */
function linkDeSaidas(lista) {
  if (lista.length !== 1) return '/'
  const [tipo, id] = String(lista[0].c).split(':')
  return tipo && id ? `/titulo/${tipo}/${id}` : '/'
}

const chaveSaida = (uid, x) => `${uid}|${x.c}|${x.d}`

/* chave de um título novo de um dublador no registro do que já foi avisado */
const chaveDublagem = (dubladorId, chave) => `${dubladorId}|${chave}`

/* último episódio que já foi ao ar, se foi nos últimos `janela` dias */
async function ultimoEpisodio(serieId, chaveTmdb, agora, janela = JANELA_DIAS) {
  const url = `${TMDB_API}/tv/${serieId}?api_key=${chaveTmdb}&language=pt-BR`
  const resposta = await fetch(url)
  if (!resposta.ok) throw new Error(`TMDB ${resposta.status} na série ${serieId}`)
  const d = await resposta.json()
  const nome = d.name || d.original_name || `Série ${serieId}`
  const ep = d.last_episode_to_air
  // devolve o motivo junto: é o que o painel do admin mostra quando dá "0 episódios"
  if (!ep?.air_date) return { serieId, serie: nome, pular: 'o TMDB não tem episódio no ar para esta série' }
  const dias = diasDesde(ep.air_date, agora)
  if (dias === null) return { serieId, serie: nome, pular: `data do último episódio ilegível (${ep.air_date})` }
  if (dias > 0) return { serieId, serie: nome, pular: `o próximo episódio é só em ${ep.air_date}` }
  if (dias < -janela) {
    return { serieId, serie: nome, pular: `o último episódio (T${ep.season_number} · E${ep.episode_number}) saiu em ${ep.air_date}, fora da janela de ${janela} dias` }
  }
  const temporadaInteira = (d.seasons || [])
    .some((t) => Number(t.season_number) === Number(ep.season_number) && soData(t.air_date) === soData(ep.air_date))
  return {
    serieId,
    serie: d.name || d.original_name || `Série ${serieId}`,
    temporada: Number(ep.season_number),
    episodio: Number(ep.episode_number),
    nome: nomeGenerico(ep.name) ? '' : ep.name, // "Episódio 4" não diz nada: o aviso já tem T2 · E4
    data: soData(ep.air_date),
    imagem: ep.still_path || d.backdrop_path || d.poster_path || null,
    poster: d.poster_path || null, // vira o ícone do aviso: dá para reconhecer a série de relance
    // streaming que solta a temporada toda: o "último episódio" saiu junto com o primeiro
    estreia: Number(ep.episode_number) === 1 || (Number(ep.episode_number) > 1 && temporadaInteira),
    temporadaInteira: Number(ep.episode_number) > 1 && temporadaInteira,
  }
}

/* o texto que chega no celular */
function montarMensagem(ep) {
  if (ep.temporadaInteira) return { titulo: ep.serie, corpo: `Temporada ${ep.temporada} completa já está no ar.` }
  if (ep.estreia) {
    return {
      titulo: ep.serie,
      corpo: ep.temporada === 1 ? 'A série estreou.' : `A temporada ${ep.temporada} estreou.`,
    }
  }
  const nome = ep.nome ? ` · ${ep.nome}` : ''
  return { titulo: ep.serie, corpo: `Episódio novo: T${ep.temporada} · E${ep.episodio}${nome}` }
}

/* quem deve receber este episódio: respeita a temporada acompanhada e os tipos ligados */
function destinatarios(ep, interessados) {
  const tipoDoAviso = ep.estreia ? 'estreia' : 'episodio'
  return interessados
    .filter((i) => i.tipo !== 'temporada' || Number(i.temporada) === ep.temporada)
    .filter((i) => i.tipos?.[tipoDoAviso] !== false)
    .map((i) => i.uid)
}

/* aparelhos ligados de uma pessoa: [{ token, aparelho, criadoEm }] */
async function aparelhosDoUsuario(db, uid) {
  const snap = await db.collection('usuarios').doc(uid).collection('aparelhos').get()
  return snap.docs.map((d) => ({ token: d.id, ...(d.data() || {}) }))
}
const soOsTokens = (aparelhos) => aparelhos.map((a) => a.token)
/* para o relatório do admin, sem expor o token inteiro */
const resumirAparelho = (a) => ({
  aparelho: a.aparelho || 'desconhecido',
  criadoEm: a.criadoEm || null,
  token: String(a.token || '').slice(0, 12) + '…',
})

/*
 * O link do aviso, sempre no endereço oficial. O aviso é tratado pelo service worker do endereço
 * onde a pessoa ligou os avisos — quem ligou no antigo (mustwatch-app.web.app) recebia o link
 * relativo e abria lá. Completo, ele abre o novo de qualquer lugar.
 */
const SITE = 'https://mustwatch.com.br' // o mesmo de src/utils/dominio.js
function linkOficial(link) {
  const caminho = String(link || '/')
  if (/^https?:\/\//i.test(caminho)) return caminho
  return `${SITE}${caminho.startsWith('/') ? '' : '/'}${caminho}`
}

/* envia e apaga os tokens que o FCM recusou (aparelho trocado, app desinstalado) */
async function enviar(db, messaging, tokens, { titulo, corpo, link: caminho, imagem, tag, icone, acoes }, logger) {
  if (!tokens.length) return { enviados: 0, removidos: 0, porToken: [] }
  const link = linkOficial(caminho)
  const etiqueta = tag || caminho || 'must-watch'
  const resultado = await messaging.sendEachForMulticast({
    tokens,
    notification: { title: titulo, body: corpo, ...(imagem ? { imageUrl: imagem } : {}) },
    // o service worker monta a notificação na mão, então tudo que ele precisa vai no data
    data: {
      link,
      tag: etiqueta,
      ...(icone ? { icone } : {}),
      ...(acoes ? { acoes: '1' } : {}),
    },
    webpush: {
      // Urgency normal (o padrão) pode ficar esperando o aparelho sair do modo de economia —
      // no Android isso vira "nunca chegou". Aviso de episódio é para mostrar na hora.
      headers: { Urgency: 'high', TTL: '86400' },
      fcmOptions: { link },
      notification: { icon: icone || '/icon-192.png', badge: '/badge-96.png', tag: etiqueta },
    },
  })
  const invalidos = []
  // o resultado de cada token, para o relatório do admin dizer QUAL aparelho falhou e por quê
  const porToken = resultado.responses.map((r, i) => ({
    token: tokens[i],
    ok: Boolean(r.success),
    erro: r.error?.code || (r.success ? '' : 'falhou'),
  }))
  resultado.responses.forEach((r, i) => {
    const codigo = r.error?.code || ''
    if (codigo.includes('registration-token-not-registered') || codigo.includes('invalid-argument')) invalidos.push(tokens[i])
  })
  // a consulta em todos os usuários precisa do índice de grupo em aparelhos.token (firestore.indexes.json → fieldOverrides;
  // faltou até dez/2026: o token recusado nunca saía e todo aviso tentava de novo o aparelho morto)
  for (const token of invalidos) {
    await db.collectionGroup('aparelhos').where('token', '==', token).get()
      .then((s) => Promise.all(s.docs.map((d) => d.ref.delete())))
      .catch((e) => logger?.warn?.(`Não deu para apagar o token recusado: ${e.message}`))
  }
  return { enviados: resultado.successCount, removidos: invalidos.length, porToken }
}

/* chave de um episódio no registro do que já foi avisado */
const chaveEpisodio = (ep) => `${ep.serieId}:s${ep.temporada}e${ep.episodio}`

/*
 * A rotina em si. Sem `enviar`, só calcula e devolve o relatório (para o botão do admin
 * conferir o que sairia antes de sair de verdade).
 * `repetir` ignora o registro do que já foi avisado — só para o admin testar de novo o mesmo
 * episódio; a rotina de todo dia nunca usa isso.
 */
/*
 * `comRelatorioDeAparelhos` existe por causa do custo: montar a lista de aparelhos de TODOS os
 * inscritos é uma consulta por pessoa, e ela só serve à tela do admin — onde ver "o aparelho
 * está registrado?" é justamente o que se quer quando nada foi enviado. Na rotina diária isso
 * é dinheiro jogado fora: na maioria dos dias nenhuma série tem episódio novo, e mesmo quando
 * tem, só os interessados naquela série precisam ter os aparelhos lidos.
 */
async function executarAvisos(db, messaging, logger, {
  chaveTmdb, agora = Date.now(), enviarDeVerdade = false, repetir = false,
  comRelatorioDeAparelhos = false,
} = {}) {
  const inscritos = await db.collection('avisosPush').get()
  if (inscritos.empty) {
    return { inscritos: 0, series: 0, episodios: 0, enviados: 0, removidos: 0, avisos: [], dispositivos: [], series_conferidas: [] }
  }

  const series = juntarInteressados(inscritos.docs)
  const ids = [...series.keys()].slice(0, MAX_SERIES_POR_RODADA)
  const seguidores = juntarSeguidores(inscritos.docs)

  const refEnviados = db.collection('indices').doc(DOC_ENVIADOS)
  const registro = repetir ? {} : ((await refEnviados.get()).data() || {})
  const jaEnviados = registro.episodios || {}
  const dublagensJaAvisadas = registro.dublagens || {}
  const saidasJaAvisadas = registro.saindo || {}

  const relatorio = []
  const dispositivos = [] // aparelhos atingidos (ou não) nesta rodada, para o admin conferir
  const conferidas = [] // o que o TMDB disse de cada série, inclusive por que foi descartada

  /*
   * Os aparelhos de cada pessoa, lidos SOB DEMANDA e uma vez só por pessoa. A tela do admin
   * pede todos de propósito (ver comRelatorioDeAparelhos); a rotina diária lê só os de quem
   * vai receber alguma coisa — e, num dia sem episódio novo, nenhum.
   */
  const aparelhosPorUid = new Map()
  async function aparelhosDe(uid) {
    if (!aparelhosPorUid.has(uid)) aparelhosPorUid.set(uid, await aparelhosDoUsuario(db, uid))
    return aparelhosPorUid.get(uid)
  }
  if (comRelatorioDeAparelhos) {
    for (const doc of inscritos.docs) await aparelhosDe(doc.id)
  }
  const listarAparelhos = (uid, resultadoPorToken) => {
    for (const a of aparelhosPorUid.get(uid) || []) {
      const r = (resultadoPorToken || []).find((t) => t.token === a.token)
      dispositivos.push({ ...resumirAparelho(a), ok: r ? Boolean(r.ok) : null, erro: r?.erro || '' })
    }
  }
  let enviados = 0
  let removidos = 0
  const novosEnviados = {}
  const novasDublagensAvisadas = {}
  const novasSaidasAvisadas = {}
  const enviadosPorUid = new Map()

  for (const serieId of ids) {
    let ep = null
    try {
      ep = await ultimoEpisodio(serieId, chaveTmdb, agora)
    } catch (erro) {
      logger?.warn?.(`Avisos: série ${serieId} falhou (${erro.message})`)
      conferidas.push({ id: serieId, serie: `Série ${serieId}`, motivo: `erro ao consultar o TMDB: ${erro.message}` })
      continue
    }
    if (ep?.pular) { conferidas.push({ id: serieId, serie: ep.serie, motivo: ep.pular }); continue }

    const chave = chaveEpisodio(ep)
    if (jaEnviados[chave]) {
      conferidas.push({ id: serieId, serie: ep.serie, motivo: `T${ep.temporada} · E${ep.episodio} já foi avisado antes (marque "Reenviar" para repetir)` })
      continue
    }

    const uids = destinatarios(ep, series.get(serieId) || [])
    if (!uids.length) {
      conferidas.push({ id: serieId, serie: ep.serie, motivo: 'tem episódio novo, mas ninguém com os avisos desse tipo ligados' })
      continue
    }
    conferidas.push({ id: serieId, serie: ep.serie, motivo: '' })

    const { titulo, corpo } = montarMensagem(ep)
    const link = ep.estreia
      ? `/serie/${ep.serieId}/temporada/${ep.temporada}`
      : `/episodio/${ep.serieId}/${ep.temporada}/${ep.episodio}`
    relatorio.push({ serie: ep.serie, titulo, corpo, pessoas: uids.length, link })

    if (!enviarDeVerdade) continue

    for (const uid of uids) {
      const aparelhos = await aparelhosDe(uid)
      const r = await enviar(db, messaging, soOsTokens(aparelhos), {
        titulo,
        corpo,
        link,
        imagem: ep.imagem ? `https://image.tmdb.org/t/p/w500${ep.imagem}` : null,
        icone: ep.poster ? `https://image.tmdb.org/t/p/w185${ep.poster}` : null,
        acoes: !ep.estreia, // estreia abre a temporada; marcar "visto" só faz sentido num episódio
      }, logger)
      enviados += r.enviados
      removidos += r.removidos
      enviadosPorUid.set(uid, r.porToken || []) // para a lista de aparelhos mostrar o resultado
    }
    novosEnviados[chave] = agora
  }

  /* dubladores seguidos: um documento por dublador, um aviso por dublador para cada pessoa */
  for (const dubladorId of [...seguidores.keys()].slice(0, MAX_DUBLADORES_POR_RODADA)) {
    let dados = null
    try {
      // o dublador inteiro (o índice em partes vem junto: indiceDublador.js)
      dados = await require('./indiceDublador').lerDubladorCompleto(db, dubladorId)
    } catch (erro) {
      logger?.warn?.(`Avisos: dublador ${dubladorId} falhou (${erro.message})`)
      conferidas.push({ id: dubladorId, serie: `Dublador ${dubladorId}`, motivo: `erro ao ler o dublador: ${erro.message}` })
      continue
    }
    const nome = String(dados?.nome || `Dublador ${dubladorId}`)
    const novas = novasDoDublador(dados, agora).filter((n) => !dublagensJaAvisadas[chaveDublagem(dubladorId, n.chave)])
    if (!novas.length) {
      conferidas.push({ id: dubladorId, serie: nome, motivo: 'nenhum título novo com essa voz nos últimos dias' })
      continue
    }
    conferidas.push({ id: dubladorId, serie: nome, motivo: '' })
    const uids = seguidores.get(dubladorId) || []
    const { titulo, corpo } = mensagemDeDublagens(nome, novas)
    const link = `/ator/${encodeURIComponent(dubladorId)}`
    relatorio.push({ serie: nome, titulo, corpo, pessoas: uids.length, link })
    if (!enviarDeVerdade) continue

    // a foto do dublador vira o ícone (a do perfil ou a que veio com as dublagens)
    const foto = dados?.foto || Object.values(dados?.obras || {}).find((o) => o?.dubladorFoto)?.dubladorFoto || null
    for (const uid of uids) {
      const r = await enviar(db, messaging, soOsTokens(await aparelhosDe(uid)), {
        titulo,
        corpo,
        link,
        imagem: novas[0].poster ? `https://image.tmdb.org/t/p/w500${novas[0].poster}` : null,
        icone: foto && !/^https?:/i.test(foto) ? `https://image.tmdb.org/t/p/w185${foto}` : (foto || null),
        tag: `dublador-${dubladorId}`,
      }, logger)
      enviados += r.enviados
      removidos += r.removidos
      enviadosPorUid.set(uid, r.porToken || [])
    }
    for (const n of novas) novasDublagensAvisadas[chaveDublagem(dubladorId, n.chave)] = agora
  }

  /* último dia no streaming: a lista já vem pronta do aparelho de cada um */
  const hoje = hojeEmSp(agora)
  for (const [uid, todas] of saidasDeHoje(inscritos.docs, hoje)) {
    const lista = todas.filter((x) => !saidasJaAvisadas[chaveSaida(uid, x)])
    if (!lista.length) continue
    const { titulo, corpo } = mensagemDeSaidas(lista)
    const link = linkDeSaidas(lista)
    relatorio.push({ serie: titulo, titulo, corpo, pessoas: 1, link })
    if (!enviarDeVerdade) continue
    const r = await enviar(db, messaging, soOsTokens(await aparelhosDe(uid)), {
      titulo,
      corpo,
      link,
      icone: lista[0].p ? `https://image.tmdb.org/t/p/w185${lista[0].p}` : null,
      tag: `saindo-${hoje}`,
    }, logger)
    enviados += r.enviados
    removidos += r.removidos
    enviadosPorUid.set(uid, r.porToken || [])
    for (const x of lista) novasSaidasAvisadas[chaveSaida(uid, x)] = agora
  }

  if (enviarDeVerdade && (Object.keys(novosEnviados).length || Object.keys(novasDublagensAvisadas).length || Object.keys(novasSaidasAvisadas).length)) {
    // guarda o que acabou de sair e descarta o que é velho demais para repetir
    const limite = agora - VALIDADE_ENVIADOS_MS
    const recentes = (mapa) => Object.fromEntries(Object.entries(mapa).filter(([, quando]) => Number(quando) > limite))
    await refEnviados.set({
      episodios: recentes({ ...jaEnviados, ...novosEnviados }),
      dublagens: recentes({ ...dublagensJaAvisadas, ...novasDublagensAvisadas }),
      saindo: recentes({ ...saidasJaAvisadas, ...novasSaidasAvisadas }),
      atualizadoEm: agora,
      // mergeFields troca os mapas inteiros: o que venceu sai de verdade (com merge: true os mapas
      // eram somados e nada saía). No "Reenviar" do admin o registro não foi lido: aí só soma.
    }, repetir ? { merge: true } : { mergeFields: ['episodios', 'dublagens', 'saindo', 'atualizadoEm'] })
  }

  // os aparelhos vão no fim, com o resultado do envio quando houve um (só os já lidos)
  for (const uid of aparelhosPorUid.keys()) listarAparelhos(uid, enviadosPorUid.get(uid))

  return {
    inscritos: inscritos.size,
    series: ids.length,
    episodios: relatorio.length,
    enviados,
    removidos,
    avisos: relatorio,
    dispositivos,
    series_conferidas: conferidas,
  }
}

function registrar(exports, { db, REGION_OPTIONS }) {
  const { onSchedule } = require('firebase-functions/v2/scheduler')
  const { onCall, HttpsError } = require('firebase-functions/v2/https')
  const { adminRequired } = require('./comum')
  const { defineSecret } = require('firebase-functions/params')
  const { getMessaging } = require('firebase-admin/messaging')
  const { logger } = require('firebase-functions')
  const TMDB_KEY = defineSecret('TMDB_KEY') // a mesma do app e da grade da Pluto
  const opcoes = { ...REGION_OPTIONS, secrets: [TMDB_KEY], timeoutSeconds: 540, memory: '512MiB' }

  // uma vez por dia, de manhã — ninguém quer o celular apitando às 3h
  exports.avisosEpisodios = onSchedule(
    { ...opcoes, schedule: '0 9 * * *', timeZone: 'America/Sao_Paulo' },
    async () => {
      try {
        const r = await executarAvisos(db, getMessaging(), logger, { chaveTmdb: TMDB_KEY.value(), enviarDeVerdade: true })
        logger.info(`Avisos: ${r.episodios} episódio(s), ${r.enviados} aparelho(s), ${r.removidos} token(s) recusado(s)`)
      } catch (erro) {
        logger.error(`Avisos: rotina falhou (${erro.message})`)
      }
    },
  )

  /*
   * admin: manda uma notificação de mentira para os aparelhos de QUEM está chamando.
   * Testa o caminho inteiro — servidor → FCM → aparelho — sem depender de existir episódio
   * novo em alguma série. Só atinge quem clicou.
   */
  exports.avisosTesteMeusAparelhos = onCall(REGION_OPTIONS, async (request) => {
    const uid = adminRequired(request, 'Só o admin pode testar os avisos.')
    const aparelhos = await aparelhosDoUsuario(db, uid)
    if (!aparelhos.length) return { enviados: 0, removidos: 0, dispositivos: [], semAparelhos: true }
    const r = await enviar(db, getMessaging(), soOsTokens(aparelhos), {
      titulo: 'Must Watch',
      corpo: `Teste do servidor (${new Date().toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo' })}): se chegou, os avisos de episódio novo vão funcionar.`,
      link: '/ajustes?aba=avisos',
      imagem: null,
      // etiqueta diferente a cada teste: dois testes seguidos nunca se substituem em silêncio
      tag: `teste-servidor-${Date.now()}`,
    }, logger)
    return {
      enviados: r.enviados,
      removidos: r.removidos,
      dispositivos: aparelhos.map((a) => {
        const t = (r.porToken || []).find((x) => x.token === a.token)
        return { ...resumirAparelho(a), ok: Boolean(t?.ok), erro: t?.erro || '' }
      }),
    }
  })

  // admin: mostra o que sairia agora (sem enviar), ou envia na hora com { enviar: true }
  exports.avisosTeste = onCall(opcoes, async (request) => {
    adminRequired(request, 'Só o admin pode testar os avisos.')
    try {
      return await executarAvisos(db, getMessaging(), logger, {
        chaveTmdb: TMDB_KEY.value(),
        // a tela do admin existe para conferir aparelho: aqui vale ler os de todo mundo
        comRelatorioDeAparelhos: true,
        enviarDeVerdade: request.data?.enviar === true,
        repetir: request.data?.repetir === true,
      })
    } catch (erro) {
      throw new HttpsError('unavailable', erro.message)
    }
  })
}

module.exports = {
  executarAvisos,
  enviar, // também os avisos ao admin (avisosAdmin.js) e os do bolão (bolao.js)
  linkOficial,
  soOsTokens,
  juntarInteressados,
  juntarSeguidores,
  novasDoDublador,
  mensagemDeDublagens,
  saidasDeHoje,
  mensagemDeSaidas,
  linkDeSaidas,
  hojeEmSp,
  aparelhosDoUsuario,
  ultimoEpisodio,
  montarMensagem,
  destinatarios,
  diasDesde,
  chaveEpisodio,
  registrar,
}
