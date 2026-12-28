/*
 * O formulário "Editar pessoa" do admin (ModalComplementoPessoa), na parte que é só REGRA:
 * o complemento local fica de reserva do TMDB, e em cada campo dá para escolher "Meu" — aí
 * o dado local prevalece (`sobrepor`). Quem não tem TMDB usa tudo o que for preenchido.
 * Quem mostra a pessoa com isso aplicado é utils/pessoa.js (mesclarPessoa, situacaoDaPessoa).
 * Testes em tests/complemento-pessoa.test.mjs.
 */

export const CAMPOS_DO_FORM = [
  // 28/12/2026: o nome pelo qual o público conhece ("Carlinhos Silveira"): pequeno, entre parênteses, abaixo do nome
  { campo: 'apelido', rotulo: 'Conhecido como (apelido)', tipo: 'texto', dica: 'Ex.: Carlinhos Silveira' },
  { campo: 'biografia', rotulo: 'Biografia', tipo: 'area' },
  { campo: 'localNascimento', rotulo: 'Local de nascimento', tipo: 'texto', dica: 'Ex.: Rio de Janeiro, RJ' },
  { campo: 'nascimento', rotulo: 'Nascimento', tipo: 'data' },
  { campo: 'falecimento', rotulo: 'Falecimento', tipo: 'data' },
]

export const SITUACOES = [
  { valor: 'ativo', rotulo: 'Em atividade' },
  { valor: 'aposentado', rotulo: 'Aposentado' },
  { valor: 'falecido', rotulo: 'Falecido' },
]

/* o formulário ao abrir, a partir do que já foi salvo (situação antiga ficava no perfil de dublador) */
export function formDoComplemento(complemento, perfil, { semTmdb = false, nomeAtual = '' } = {}) {
  const c = complemento || {}
  const p = perfil || {}
  return {
    nome: c.nome || (semTmdb ? nomeAtual : ''),
    foto: c.foto || '',
    apelido: c.apelido || '',
    biografia: c.biografia || '',
    localNascimento: c.localNascimento || '',
    nascimento: c.nascimento || '',
    falecimento: c.falecimento || '',
    situacao: c.situacao || p.situacao || (p.falecido ? 'falecido' : ''),
    starTalent: c.starTalent === true,
  }
}

/* o dado do TMDB para o campo (o TMDB não tem "situação": só dá para inferir "falecido" pela data) */
export function valorDoTmdb(pessoaTmdb, campo, semTmdb = false) {
  if (semTmdb) return null
  if (campo === 'situacao') return pessoaTmdb?.falecimento ? 'falecido' : null
  return pessoaTmdb?.[campo] || null
}

/* de onde vem o que aparece no app: 'meu', 'tmdb' ou null (nenhum dos dois) */
export function fonteDoCampo(tmdb, meu, usaMeu) {
  if (tmdb && meu && usaMeu) return 'meu'
  if (tmdb) return 'tmdb'
  return meu ? 'meu' : null
}

export const pareceLinkDeImagem = (texto) => /^https?:\/\/\S+$/i.test(String(texto || '').trim())

/*
 * De onde veio a foto da pessoa (o "Atual" do Editar): usaTmdb (a do TMDB vale), url (a salva no
 * app) e origem (complemento.origens.foto: 'wiki' quando copiada da Dublagem Wiki para o Storage).
 */
export function origemDaFotoPessoa({ url = '', usaTmdb = false, origem = null } = {}) {
  if (usaTmdb) return 'Do TMDB'
  const u = String(url || '').trim()
  if (!u) return 'Sem foto'
  if (/\/o\/pessoas%2F/.test(u)) return origem === 'wiki' ? 'Da Dublagem Wiki' : 'Enviada do aparelho'
  if (/wikia|fandom/.test(u)) return 'Da Dublagem Wiki'
  return 'Link colado'
}

/* link de apoio: vazio vale; preenchido, só http(s) */
export function urlValida(url) {
  const limpo = String(url || '').trim()
  if (!limpo) return true
  try { return ['http:', 'https:'].includes(new URL(limpo).protocol) } catch { return false }
}

/* "1965-03-12" → "12/03/1965" (o formulário mostra datas assim); incompleta volta como veio */
export function dataBr(iso) {
  if (!iso) return ''
  const [a, m, d] = String(iso).split('-')
  return d && m && a ? `${d}/${m}/${a}` : iso
}

/* o que o TMDB tem para o campo, curto, para mostrar ao lado do "Usar: TMDB" */
export function resumoDoCampo(campo, valor) {
  if (!valor) return ''
  if (campo === 'nascimento' || campo === 'falecimento') return dataBr(valor)
  return valor.length > 70 ? `${valor.slice(0, 70)}…` : valor
}

/*
 * Origem da biografia ao salvar: igual ao texto da wiki → 'wiki'; igual ao gerado → 'gerada';
 * igual ao que já estava → mantém; qualquer edição → 'manual'; vazia → null.
 */
export function origemDaBiografia({ bio, daWiki = '', gerado = '', original = { texto: '', origem: null } }) {
  const texto = String(bio || '').trim()
  if (!texto) return null
  if (daWiki && texto === daWiki) return 'wiki'
  if (gerado && texto === gerado.trim()) return 'gerada'
  if (texto === original.texto) return original.origem
  return 'manual'
}

/*
 * O perfil da Dublagem Wiki → o que preencher: { valores, preenchidos (rótulos), situacao }.
 * Nome só para quem não tem TMDB (o de quem tem vem sempre do TMDB).
 */
export function camposDaWiki(perfil, { semTmdb = false } = {}) {
  const valores = {}
  const preenchidos = []
  const aplicar = (campo, valor, rotulo) => {
    if (!valor) return
    valores[campo] = valor
    preenchidos.push(rotulo)
  }
  if (semTmdb) aplicar('nome', perfil?.nome, 'nome')
  aplicar('foto', perfil?.foto, 'foto')
  aplicar('biografia', perfil?.biografia, 'biografia')
  aplicar('localNascimento', perfil?.localNascimento, 'local')
  aplicar('nascimento', perfil?.nascimento, 'nascimento')
  aplicar('falecimento', perfil?.falecimento, 'falecimento')
  if (perfil?.situacao) preenchidos.push('situação')
  return { valores, preenchidos, situacao: perfil?.situacao || null }
}

/*
 * O que vai para a gravação: o complemento (sem "ativo" à toa, "Meu" só onde há dado seu, sem
 * nome de quem tem TMDB) e, para dublador, o perfil (com os campos antigos por compatibilidade).
 *   situacao: a que aparece na tela (com a trava de "Falecido" pela data já aplicada)
 */
/* data completa ("AAAA-MM-DD") ou só o ano ("AAAA"); o resto (um ano pela metade, "19") vira '' */
export const dataOuAnoValida = (v) => (/^\d{4}(?:-\d{2}-\d{2})?$/.test(String(v || '').trim()) ? String(v).trim() : '')

export function dadosParaSalvar({ form, sobrepor, situacao, semTmdb = false, ehDublador = false, urlApoio = '', origemBiografia = null, daWiki = {} }) {
  // o que veio do "Preencher pela wiki" e não foi mexido continua com a origem "wiki" (utils/origemPessoa.js)
  const origensSugeridas = Object.fromEntries(Object.entries(daWiki || {})
    .filter(([campo, valor]) => valor && String(form[campo] || '').trim() === String(valor).trim())
    .map(([campo]) => [campo, 'wiki']))
  const complemento = {
    ...form,
    nascimento: dataOuAnoValida(form.nascimento),
    falecimento: dataOuAnoValida(form.falecimento),
    origemBiografia,
    origensSugeridas,
    situacao: form.situacao || (situacao !== 'ativo' ? situacao : ''),
    sobrepor: [...sobrepor].filter((c) => (c === 'situacao' ? form.situacao : form[c])),
  }
  // com TMDB, o nome só fica quando é "Meu" (corrigido à mão); sem TMDB, é o nome da página
  if (!semTmdb && !complemento.sobrepor.includes('nome')) complemento.nome = ''
  const perfil = ehDublador
    ? {
        situacao,
        falecido: situacao === 'falecido',
        emAtividade: situacao === 'ativo',
        urlApoio: String(urlApoio || '').trim() || null,
      }
    : null
  return { complemento, perfil }
}
