/*
 * Lê o resumo de um estúdio (estudiosObras/{slug}/partes/*, versão 2, mantido pelo servidor).
 * Recebe as partes (ou uma só) e junta; cada parte tem:
 *   { obras: { [chave]: { tipo, id, titulo, poster, ano } },
 *     dubladores: { [id]: { nome, foto } },
 *     pares: { [idVinculo]: { o: chave, d: dubladorId, p: personagem, a: atorNome } } }
 * e, na parte 0, a equipe: { d: [[nome, títulos]], t: [...] } (quem mais dirigiu e traduziu ali) e os
 * marcantes: [{ n, k, o, q, i }] (os 12 personagens com foto; utils/personagensDaObra.js)
 * e monta o formato da página (equipe: { direcao: [{ nome, total }], traducao: [...] }, marcantes):
 *   { nome, obras: [{ chave, tipo, id, titulo, poster, ano, totalDubladores }],
 *     dubladores: [{ id | local, nome, foto, obras: [chave], papeis: { chave: [{ atorNome, personagem }] } }] }
 * Só conta o que tem par (obra/dublador sem vínculo sobra no documento até a compactação).
 * Devolve null se nenhuma parte for da versão 2.
 */
const idTmdb = (v) => (Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : null)

const mapa = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {})

export function lerResumoEstudio(partes) {
  const validas = (Array.isArray(partes) ? partes : [partes]).filter((p) => p && Number(p.versao) === 2)
  if (!validas.length) return null
  const metaObras = Object.assign({}, ...validas.map((p) => mapa(p.obras)))
  const metaDubladores = Object.assign({}, ...validas.map((p) => mapa(p.dubladores)))
  const pares = validas.flatMap((p) => Object.values(mapa(p.pares)))
  const obras = new Map()
  const dubladores = new Map()

  for (const par of pares) {
    const chave = String(par?.o || '')
    const idDublador = String(par?.d || '')
    const meta = metaObras[chave]
    const tipo = meta?.tipo === 'serie' ? 'serie' : meta?.tipo === 'filme' ? 'filme' : null
    const id = idTmdb(meta?.id)
    const titulo = String(meta?.titulo || '').trim()
    const nomeDublador = String(metaDubladores[idDublador]?.nome || '').trim()
    if (!chave || !tipo || !id || !titulo || !idDublador || !nomeDublador) continue

    let obra = obras.get(chave)
    if (!obra) {
      obra = { chave, tipo, id, titulo, poster: meta.poster || null, ano: meta.ano ? String(meta.ano) : null, quem: new Set() }
      obras.set(chave, obra)
    }
    obra.quem.add(idDublador)

    let d = dubladores.get(idDublador)
    if (!d) {
      d = idTmdb(idDublador) ? { id: idTmdb(idDublador) } : { local: idDublador }
      Object.assign(d, { nome: nomeDublador, foto: metaDubladores[idDublador]?.foto || null, obras: new Set(), papeis: {} })
      dubladores.set(idDublador, d)
    }
    d.obras.add(chave)
    if (par.p || par.a) {
      const lista = d.papeis[chave] || (d.papeis[chave] = [])
      if (!lista.some((x) => x.personagem === (par.p || null) && x.atorNome === (par.a || null))) {
        lista.push({ atorNome: par.a || null, personagem: par.p || null })
      }
    }
  }

  const listaObras = [...obras.values()]
    .map(({ quem, ...o }) => ({ ...o, totalDubladores: quem.size }))
    .sort((a, b) => String(b.ano || '').localeCompare(String(a.ano || '')) || a.titulo.localeCompare(b.titulo, 'pt-BR'))
  // títulos de cada dublador na mesma ordem da lista (mais recentes primeiro)
  const posicao = new Map(listaObras.map((o, i) => [o.chave, i]))
  const listaDubladores = [...dubladores.values()]
    .map((d) => ({ ...d, obras: [...d.obras].sort((a, b) => posicao.get(a) - posicao.get(b)) }))
    .sort((a, b) => b.obras.length - a.obras.length || a.nome.localeCompare(b.nome, 'pt-BR'))

  const equipe = validas.find((p) => p.equipe)?.equipe || {}
  const pessoas = (lista) => (Array.isArray(lista) ? lista : [])
    .filter((x) => Array.isArray(x) && x[0])
    .map(([nome, total]) => ({ nome: String(nome), total: Number(total) || 0 }))
  return {
    nome: validas.find((p) => p.nome)?.nome || null,
    obras: listaObras,
    dubladores: listaDubladores,
    equipe: { direcao: pessoas(equipe.d), traducao: pessoas(equipe.t) },
    marcantes: validas.find((p) => Array.isArray(p.marcantes))?.marcantes || [],
  }
}
