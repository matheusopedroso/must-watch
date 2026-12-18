/*
 * Índice do dublador enxuto (dubladores/{id}.obras): cada obra só guarda o que tem valor.
 *   - campo vazio (null, '', []) não é gravado: a leitura devolve o padrão (entradaDoIndice)
 *   - a foto do dublador fica UMA vez no documento (dubladores/{id}.foto), não em cada obra
 * Cerca de 20% menor por obra (~390 → ~310 bytes); o Mauro Ramos, com ~1000 obras, cai uns 70 KB.
 *
 * Segunda etapa (nov/2026: o Mauro Ramos chegou a 1.732 obras e 609 KB, perto da trava de 2.000):
 *   - chave, tipo, id e atorId saem quando repetem o nome da entrada ("filme:1717|14721");
 *   - a imagem do personagem no nosso Storage vira "@arquivo~token…" (~80 em vez de ~200 caracteres);
 *   - adicionadoEm sai depois de 30 dias (só os avisos de "título novo" usam, e só os de 2 dias).
 * Só a compactação de domingo (functions/compactarIndices.js) grava assim; a volta é EXATA
 * (entradaExpandida). TODA leitura de dubladores/{id} passa por dubladorExpandido — no app e no
 * servidor — e assim o resto do código vê a obra como sempre foi.
 * Gravação: utils/gravacoesDublagem.js · compactação dos antigos: functions/compactarIndices.js
 * (rotina de domingo). Vai também para o servidor (utils/paraServidor.js). Testes em
 * tests/indice-compacto.test.mjs.
 */

// campos de uma obra no índice que podem ficar de fora quando vazios (o resto é a identidade da obra)
export const CAMPOS_OPCIONAIS = ['personagem', 'personagemImagem', 'imagensPorPapel', 'atorFoto', 'poster', 'ano', 'estudio', 'estudios', 'temporadas', 'observacao', 'origem', 'anoDublagem']
const PADROES = { personagem: null, personagemImagem: null, imagensPorPapel: null, atorFoto: null, poster: null, ano: null, estudio: null, estudios: null, temporadas: [], observacao: null, origem: null, anoDublagem: null }

const vazio = (v) => v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length)

/*
 * Para gravar com merge: o vazio vira apagar() (some o valor antigo, se havia) e a foto do
 * dublador sai da obra. apagar: deleteField() no app, FieldValue.delete() no servidor.
 */
export function entradaParaGravar(entrada = {}, apagar = () => null) {
  const saida = {}
  for (const [campo, valor] of Object.entries(entrada)) {
    if (campo === 'dubladorFoto') continue
    saida[campo] = CAMPOS_OPCIONAIS.includes(campo) && vazio(valor) ? apagar() : valor
  }
  saida.dubladorFoto = apagar()
  return saida
}

/* Para ler: a obra como era antes (com os padrões) e a foto do dublador vinda do documento (a atual) */
export function entradaDoIndice(entrada = {}, documento = {}) {
  return { ...PADROES, ...entrada, dubladorFoto: documento?.foto || entrada?.dubladorFoto || null }
}

/* a foto que mais aparece nas obras (a do documento, se já houver) */
function fotoDoDublador(dados = {}) {
  if (dados.foto) return String(dados.foto)
  const contagem = new Map()
  for (const e of Object.values(dados.obras || {})) {
    if (e?.dubladorFoto) contagem.set(e.dubladorFoto, (contagem.get(e.dubladorFoto) || 0) + 1)
  }
  return [...contagem].sort((a, b) => b[1] - a[1])[0]?.[0] || null
}

/*
 * Um documento de dublador já gravado → { obras, foto, mudou } com as obras enxutas.
 * mudou = false: já estava compacto (nada a gravar).
 */
export function compactarIndiceDublador(dados = {}, agora = Date.now()) {
  const foto = fotoDoDublador(dados)
  let mudou = Boolean(foto && !dados.foto)
  const obras = {}
  for (const [chave, entrada] of Object.entries(dados.obras && typeof dados.obras === 'object' ? dados.obras : {})) {
    if (!entrada || typeof entrada !== 'object') { obras[chave] = entrada; continue }
    const limpa = {}
    for (const [campo, valor] of Object.entries(entrada)) {
      if (campo === 'dubladorFoto' || (CAMPOS_OPCIONAIS.includes(campo) && vazio(valor))) { mudou = true; continue }
      limpa[campo] = valor
    }
    // segunda etapa: o que o nome da entrada já diz, a imagem curta e o adicionadoEm antigo
    const enxuta = entradaEnxuta(chave, limpa, agora)
    if (enxuta.mudou) mudou = true
    obras[chave] = enxuta.saida
  }
  return { obras, foto, mudou }
}

/* ── segunda etapa: o que se tira e como volta ── */

// a imagem do personagem copiada para o nosso Storage (functions: copiarFotosWiki; app: Trocar imagem)
export const PREFIXO_IMAGEM_PERSONAGEM = 'https://firebasestorage.googleapis.com/v0/b/filmtoday-1276.firebasestorage.app/o/personagens%2F'
const MEIO_IMAGEM = '?alt=media&token='
const DIAS_ADICIONADO = 30

/* a URL do Storage → "@arquivo~token&v=…" (só quando a volta é exata; o resto fica como está) */
export function imagemCurta(url) {
  if (typeof url !== 'string' || !url.startsWith(PREFIXO_IMAGEM_PERSONAGEM)) return url
  const resto = url.slice(PREFIXO_IMAGEM_PERSONAGEM.length)
  const i = resto.indexOf(MEIO_IMAGEM)
  if (i <= 0) return url
  const curta = `@${resto.slice(0, i)}~${resto.slice(i + MEIO_IMAGEM.length)}`
  return imagemCompleta(curta) === url ? curta : url
}

/* "@arquivo~token…" → a URL de volta (o resto passa igual) */
export function imagemCompleta(valor) {
  if (typeof valor !== 'string' || !valor.startsWith('@')) return valor
  const i = valor.indexOf('~')
  if (i < 0) return `${PREFIXO_IMAGEM_PERSONAGEM}${valor.slice(1)}?alt=media`
  return `${PREFIXO_IMAGEM_PERSONAGEM}${valor.slice(1, i)}${MEIO_IMAGEM}${valor.slice(i + 1)}`
}

/* o que o nome da entrada já diz: "filme:1717|14721" → { chave, tipo, id, atorId } (null se não segue o padrão) */
export function identidadeDaChave(chaveIndice) {
  const m = /^(filme|serie):(\d+)\|(.+)$/.exec(String(chaveIndice || ''))
  if (!m) return null
  return { chave: `${m[1]}:${m[2]}`, tipo: m[1], id: Number(m[2]), atorId: /^\d+$/.test(m[3]) ? Number(m[3]) : m[3] }
}

/* a entrada como era antes da compactação (o que falta volta do nome da entrada) */
export function entradaExpandida(chaveIndice, entrada) {
  if (!entrada || typeof entrada !== 'object') return entrada
  const identidade = identidadeDaChave(chaveIndice)
  const saida = identidade ? { ...identidade, ...entrada } : { ...entrada }
  if (typeof saida.personagemImagem === 'string' && saida.personagemImagem.startsWith('@')) saida.personagemImagem = imagemCompleta(saida.personagemImagem)
  return saida
}

/* o documento do dublador com as obras expandidas (a forma que o resto do código conhece) */
export function dubladorExpandido(dados) {
  if (!dados || typeof dados !== 'object' || !dados.obras || typeof dados.obras !== 'object') return dados
  const obras = {}
  for (const [chave, entrada] of Object.entries(dados.obras)) obras[chave] = entradaExpandida(chave, entrada)
  return { ...dados, obras }
}

/* a entrada enxuta para gravar (segunda etapa), já sem os vazios; mudou: se tirou algo */
function entradaEnxuta(chaveIndice, entrada, agora) {
  const identidade = identidadeDaChave(chaveIndice)
  const saida = {}
  let mudou = false
  for (const [campo, valor] of Object.entries(entrada)) {
    if (identidade && campo in identidade && identidade[campo] === valor) { mudou = true; continue }
    if (campo === 'adicionadoEm' && Number(valor) && agora - Number(valor) > DIAS_ADICIONADO * 86400000) { mudou = true; continue }
    if (campo === 'personagemImagem') {
      const curta = imagemCurta(valor)
      if (curta !== valor) mudou = true
      saida[campo] = curta
      continue
    }
    saida[campo] = valor
  }
  return { saida, mudou }
}

/*
 * Índice do dublador EM PARTES (plano claude/plano-indice-dublador-em-partes.md; o documento tem limite
 * de 1 MB e o Mauro Ramos chegou a ~609 KB em 12/2026). Formato:
 *   dubladores/{id}             o perfil (nome, foto, situação, destaques, vozesAdicionais…) e partes: N
 *   dubladores/{id}/partes/{n}  { obras } — n de 0 a N-1; a obra mora na parte parteDaObra(chave, N)
 * Sem "partes" (ou 0), tudo como sempre: as obras no próprio documento. Quem lê junta as partes com
 * juntarPartes ANTES de dubladorExpandido — no app (services/firebase/indiceDoDublador.js) e no
 * servidor (functions/indiceDublador.js); o resto do código continua vendo um documento só.
 * Passo 1 (12/2026): só a leitura. Nenhum dublador tem partes até a migração (passo 3).
 */
export const OBRAS_POR_PARTE = 1200

/* quantas partes o documento declara (0 = não dividido) */
export const partesDoIndice = (dados) => {
  const n = Math.floor(Number(dados?.partes) || 0)
  return n > 0 && n <= 50 ? n : 0
}

/*
 * Em que parte mora a obra (pela chave da entrada, "filme:1717|14721"): quem grava sabe a parte sem
 * ler nada antes. FNV-1a de 32 bits — estável entre app e servidor, e espalha bem.
 */
export function parteDaObra(chaveIndice, partes) {
  const n = Math.floor(Number(partes) || 0)
  if (n <= 1) return 0
  let h = 0x811c9dc5
  const texto = String(chaveIndice)
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h % n
}

/* quantas partes para um total de obras (folga de 25% para crescer sem dividir de novo logo) */
export const partesPara = (totalObras) => Math.max(1, Math.ceil((Number(totalObras) || 0) * 1.25 / OBRAS_POR_PARTE))

/*
 * O documento principal + as partes → um documento só, com todas as obras (a parte vale mais que o
 * principal: na migração, a obra pode estar nos dois por um instante). Sem partes declaradas: o mesmo.
 */
export function juntarPartes(principal, partes = []) {
  if (!principal || typeof principal !== 'object' || !partesDoIndice(principal)) return principal
  const obras = { ...(principal.obras && typeof principal.obras === 'object' ? principal.obras : {}) }
  for (const p of partes || []) if (p?.obras && typeof p.obras === 'object') Object.assign(obras, p.obras)
  return { ...principal, obras }
}

/*
 * ---- Passo 2: as gravações (plano claude/plano-indice-dublador-em-partes.md) ----
 * Quem grava não lê o documento antes: sabe quantas partes cada dublador tem pelo registro
 * indices/partesDosDubladores ({ dubladores: { [id]: N } }, gravado pela divisão — passo 3) ou, na rotina,
 * pelos documentos que ela já leu. N = 0 (ou ausente): o dublador não é dividido e a gravação sai IDÊNTICA
 * à de sempre. O firestore.rules recusa obras no principal de quem tem partes: um registro velho no
 * navegador do admin falha alto (o lote inteiro), em vez de gravar no lugar errado.
 */
export const REGISTRO_DE_PARTES = 'partesDosDubladores' // indices/partesDosDubladores

/* o registro lido → partesDe(id) → N (0 = não dividido) */
export function partesDoRegistro(dados) {
  const mapa = dados?.dubladores && typeof dados.dubladores === 'object' ? dados.dubladores : {}
  return (id) => partesDoIndice({ partes: mapa[String(id)] })
}

/* os documentos já lidos (com o campo `partes` do principal) → partesDe(id) */
export function partesDosDocs(docs = []) {
  const mapa = new Map()
  for (const d of docs) {
    const n = partesDoIndice(typeof d?.data === 'function' ? d.data() : d?.dados)
    if (n) mapa.set(String(d.id), n)
  }
  return (id) => mapa.get(String(id)) || 0
}

/* o documento onde mora a entrada: 'dubladores/{id}' ou 'dubladores/{id}/partes/{p}' */
export function caminhoDaEntrada(id, chaveIndice, partes) {
  const n = partesDoIndice({ partes })
  return n ? `dubladores/${id}/partes/${parteDaObra(chaveIndice, n)}` : `dubladores/${id}`
}

/*
 * As gravações [[caminho, valor, ...resto]] (set com merge) com as obras de cada dublador dividido
 * levadas para a parte certa: o principal fica com o resto (nome, foto, vozesAdicionais…) e cada parte
 * recebe { obras: { …só as dela }, atualizadoEm }. Quem não é dividido (partesDe → 0) sai como veio,
 * no mesmo lugar da lista. Nunca manda mapa vazio (no set com merge, `campo: {}` troca o campo inteiro).
 */
export function rotearGravacoesDoDublador(gravacoes = [], partesDe = () => 0, agora = Date.now()) {
  const saida = []
  for (const item of gravacoes) {
    const [caminho, valor, ...resto] = item
    const m = /^dubladores\/([^/]+)$/.exec(String(caminho))
    const n = m ? partesDoIndice({ partes: partesDe(m[1]) }) : 0
    const obras = valor && typeof valor === 'object' ? valor.obras : null
    if (!n || !obras || typeof obras !== 'object' || !Object.keys(obras).length) { saida.push(item); continue }
    const { obras: _obras, ...principal } = valor
    if (Object.keys(principal).length) saida.push([caminho, principal, ...resto])
    const porParte = new Map()
    for (const [chaveIndice, entrada] of Object.entries(obras)) {
      const p = parteDaObra(chaveIndice, n)
      if (!porParte.has(p)) porParte.set(p, {})
      porParte.get(p)[chaveIndice] = entrada
    }
    for (const [p, daParte] of [...porParte].sort((a, b) => a[0] - b[0])) {
      saida.push([`${caminho}/partes/${p}`, { obras: daParte, atualizadoEm: agora }, ...resto])
    }
  }
  return saida
}

/*
 * Atualizações por campo dentro de `obras` (FieldPath('obras', chaveIndice, …) no servidor e no "trocar
 * estúdio"): [{ chaveIndice, ... }] → Map(caminho → [itens]) — cada item no documento onde a entrada mora.
 */
export function agruparPorDocumento(id, itens = [], partes = 0, chaveDe = (x) => x.chaveIndice) {
  const grupos = new Map()
  for (const item of itens) {
    const caminho = caminhoDaEntrada(id, chaveDe(item), partes)
    if (!grupos.has(caminho)) grupos.set(caminho, [])
    grupos.get(caminho).push(item)
  }
  return grupos
}
