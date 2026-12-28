/*
 * Índice de busca de dubladores (indices/dubladoresBusca), formato compacto (versão 2):
 *   { versao: 2, dados: texto JSON de { id: [nome, foto, nº de títulos, [estúdios], [títulos], falecimento?] } }
 * É o documento que mais cresce (um item por dublador, limite de 1 MB), então cada item
 * leva só o que a Busca e a tela /dubladores mostram:
 *   - foto do TMDB sem "/" e ".jpg" ("/abc.jpg" → "abc"); link de outro site fica inteiro
 *   - até 2 estúdios (o 1º é o principal, que a Busca mostra) e 2 títulos de até 40 letras
 *   - "Em memória" (tela /dubladores): o ano do falecimento, ou 1 quando só se sabe que faleceu;
 *     quem está vivo não leva o 6º item (marcaDeFalecimento)
 *   - o apelido ("Conhecido como", 28/12/2026) no 7º item, para a Busca achar por ele; quem tem apelido e está
 *     vivo leva 0 no 6º
 * O formato antigo ([nome, foto, obras, estúdio, [títulos], [estúdios]]) continua sendo lido.
 *
 * Partes: passando de ALVO_PARTE_BUSCA, o índice se divide sozinho (dividirIndiceBusca):
 *   indices/dubladoresBusca     → { versao: 2, partes: N, dados, atualizadoEm }  (a 1ª parte)
 *   indices/dubladoresBusca-1…  → { versao: 2, dados, atualizadoEm }             (só se N > 1)
 * Quem lê junta as partes (services/firebase/pessoas.js). O mesmo código monta no servidor
 * (functions/indices.js, pelo utils/paraServidor.js) e no botão do admin.
 */
const MAX_ESTUDIOS = 2
const MAX_TITULOS = 2
const MAX_TITULO = 40

export const compactarFoto = (foto) => {
  const m = /^\/([A-Za-z0-9_-]+)\.jpg$/.exec(String(foto || ''))
  return m ? m[1] : foto || null
}
export const expandirFoto = (foto) => (!foto ? null : /^[A-Za-z0-9_-]+$/.test(foto) ? `/${foto}.jpg` : foto)

const cortar = (texto, max) => {
  const t = String(texto || '').trim()
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t
}

/*
 * Faleceu? → o ano (1995), 1 (faleceu, sem data) ou 0. A mesma regra da página da pessoa
 * (utils/pessoa.js → situacaoDaPessoa): a situação marcada como "Meu" prevalece; senão a data de
 * falecimento ("AAAA-MM-DD" ou só "AAAA"); senão a situação do complemento (pessoas/{id}) ou,
 * sem ela, a do perfil antigo no documento do dublador (dubladores/{id}).
 */
export function marcaDeFalecimento(complemento, dublador) {
  const c = complemento || {}
  const d = dublador || {}
  if (Array.isArray(c.sobrepor) && c.sobrepor.includes('situacao') && c.situacao && c.situacao !== 'falecido') return 0
  const ano = Number(/^(\d{4})/.exec(String(c.falecimento || ''))?.[1])
  if (ano >= 1800 && ano <= 2999) return ano
  if (c.falecimento || c.situacao === 'falecido') return 1
  if (!c.situacao && (d.situacao === 'falecido' || d.falecido === true)) return 1
  return 0
}

// lista: [{ id, nome, foto, obras, titulos: [], estudios: [], falecido? }] → objeto para JSON
export function montarIndiceBusca(lista = []) {
  const pessoas = {}
  for (const d of lista) {
    if (!d?.id || !d?.nome) continue
    pessoas[d.id] = [
      String(d.nome).slice(0, 120),
      compactarFoto(d.foto),
      Number(d.obras) || 0,
      (d.estudios || []).filter(Boolean).slice(0, MAX_ESTUDIOS).map((e) => cortar(e, 60)),
      (d.titulos || []).filter(Boolean).slice(0, MAX_TITULOS).map((t) => cortar(t, MAX_TITULO)),
    ]
    const apelido = String(d.apelido || '').trim().slice(0, 60)
    if (Number(d.falecido) > 0 || apelido) pessoas[d.id].push(Number(d.falecido) > 0 ? Number(d.falecido) : 0)
    if (apelido) pessoas[d.id].push(apelido)
  }
  return pessoas
}

// documento lido → [{ id, nome, foto, obras, estudio, titulos, estudios, falecido?, anoFalecimento? }]
export function lerIndiceBusca(doc) {
  let pessoas = {}
  try {
    pessoas = typeof doc?.dados === 'string' ? JSON.parse(doc.dados) : doc?.pessoas || {} // pessoas: formato bem antigo
  } catch { pessoas = {} }
  const lista = (v) => (Array.isArray(v) ? v : [])
  const v2 = Number(doc?.versao) === 2
  return Object.entries(pessoas).map(([id, item]) => {
    const [nome, foto, obras] = item
    const estudios = v2 ? lista(item[3]) : (lista(item[5]).length ? lista(item[5]) : (item[3] ? [item[3]] : []))
    const titulos = lista(item[4])
    const lido = { id, nome, foto: expandirFoto(foto), obras: Number(obras) || 0, estudio: estudios[0] || null, titulos, estudios }
    // só no formato 2 (no antigo, o 6º item eram os estúdios)
    const falecimento = v2 ? Number(item[5]) || 0 : 0
    if (falecimento) Object.assign(lido, { falecido: true, anoFalecimento: falecimento > 1 ? falecimento : null })
    if (v2 && typeof item[6] === 'string' && item[6]) lido.apelido = item[6]
    return lido
  })
}

// cada parte fica abaixo disto (o limite do Firestore é 1 MB; o aviso de 50% fica de fora)
export const ALVO_PARTE_BUSCA = 450_000
export const idParteBusca = (n) => (n ? `dubladoresBusca-${n}` : 'dubladoresBusca')
const bytesDe = (texto) => new TextEncoder().encode(texto).length

/* objeto do montarIndiceBusca → { principal, extras: [doc], bytes, maiorParte } */
export function dividirIndiceBusca(pessoas = {}, agora = Date.now(), alvo = ALVO_PARTE_BUSCA) {
  const partes = [[]]
  let tamanho = 2
  for (const par of Object.entries(pessoas)) {
    const t = bytesDe(JSON.stringify(par)) + 1
    if (tamanho + t > alvo && partes.at(-1).length) {
      partes.push([])
      tamanho = 2
    }
    partes.at(-1).push(par)
    tamanho += t
  }
  const dados = partes.map((p) => JSON.stringify(Object.fromEntries(p)))
  const tamanhos = dados.map(bytesDe)
  return {
    principal: { versao: 2, partes: dados.length, dados: dados[0], atualizadoEm: agora },
    extras: dados.slice(1).map((d) => ({ versao: 2, dados: d, atualizadoEm: agora })),
    bytes: tamanhos.reduce((a, b) => a + b, 0),
    maiorParte: Math.max(...tamanhos),
  }
}
