/*
 * Índice do dublador enxuto (dubladores/{id}.obras): cada obra só guarda o que tem valor.
 *   - campo vazio (null, '', []) não é gravado: a leitura devolve o padrão (entradaDoIndice)
 *   - a foto do dublador fica UMA vez no documento (dubladores/{id}.foto), não em cada obra
 * Cerca de 20% menor por obra (~390 → ~310 bytes); o Mauro Ramos, com ~1000 obras, cai uns 70 KB.
 * Gravação: utils/gravacoesDublagem.js · compactação dos antigos: functions/compactarIndices.js
 * (rotina de domingo). Vai também para o servidor (utils/paraServidor.js). Testes em
 * tests/indice-compacto.test.mjs.
 */

// campos de uma obra no índice que podem ficar de fora quando vazios (o resto é a identidade da obra)
export const CAMPOS_OPCIONAIS = ['personagem', 'personagemImagem', 'atorFoto', 'poster', 'ano', 'estudio', 'estudios', 'temporadas', 'observacao', 'origem']
const PADROES = { personagem: null, personagemImagem: null, atorFoto: null, poster: null, ano: null, estudio: null, estudios: null, temporadas: [], observacao: null, origem: null }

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
export function compactarIndiceDublador(dados = {}) {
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
    obras[chave] = limpa
  }
  return { obras, foto, mudou }
}
