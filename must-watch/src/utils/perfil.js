/*
 * O perfil que a pessoa preenche (Perfil → Conta → Editar perfil).
 *
 *   { nome, sobrenome, nascimento, foto, generos: [ids], filmes: [títulos], series: [títulos],
 *     generoFavorito, filmeDaVida, serieDaVida }
 *
 * Gêneros (até 3), filmes e séries da vida (até 5 cada) são LISTAS. Os campos de um só
 * (generoFavorito, filmeDaVida, serieDaVida) continuam gravados com o 1º de cada lista: o que já
 * lia o perfil (o banner do Perfil, o "Decide por mim", uma versão antiga do app aberta em outro
 * aparelho) segue funcionando, e perfil antigo (só os de um) vira lista de um ao ser lido.
 *
 * Mora no MESMO documento de configurações que já era lido e gravado (configuracoes/
 * preferencias): nenhuma leitura a mais no Firestore, e a foto chega junto com o resto na
 * abertura — sem segunda ida ao servidor só para desenhar o avatar.
 *
 * Duas decisões que valem explicação:
 *
 * 1. Guarda a DATA DE NASCIMENTO, não a idade. Idade guardada envelhece errado: quem
 *    escreveu 30 continua 30 para sempre. A idade é calculada na hora de mostrar.
 * 2. Filme e série da vida são TÍTULOS ESCOLHIDOS, não texto livre: guardam
 *    { chave, tipo, id, titulo, ano, poster }, então viram cartão com pôster e link para
 *    a página — e não "O Poderoso Chefao" escrito errado, que não leva a lugar nenhum.
 *
 * A foto fica como data URL (utils/fotoPerfil.js reduz para 192px antes), por volta de
 * 8 kB. O Firestore cobra por documento, não por byte, e o teto do documento é 1 MiB.
 *
 * Testes em tests/perfil.test.mjs.
 */
export const PERFIL_PADRAO = {
  nome: '',
  sobrenome: '',
  nascimento: '', // 'AAAA-MM-DD'
  foto: '',
  generos: [],
  filmes: [],
  series: [],
  generoFavorito: null,
  filmeDaVida: null,
  serieDaVida: null,
}

export const MAX_GENEROS = 3
export const MAX_FILMES_DA_VIDA = 5
export const MAX_SERIES_DA_VIDA = 5

export const LIMITE_NOME = 40
export const LIMITE_SOBRENOME = 60
export const IDADE_MAXIMA = 120

const texto = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max)

/* a data só vale se for uma data de verdade, no passado e dentro de uma vida humana */
export function nascimentoValido(valor, agora = Date.now()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(valor || ''))) return false
  const [ano, mes, dia] = valor.split('-').map(Number)
  const data = new Date(Date.UTC(ano, mes - 1, dia))
  if (data.getUTCFullYear() !== ano || data.getUTCMonth() !== mes - 1 || data.getUTCDate() !== dia) return false
  const hoje = new Date(agora)
  if (data.getTime() > hoje.getTime()) return false
  return idadeEm(valor, agora) <= IDADE_MAXIMA
}

/* idade em anos completos (null se não houver data) */
export function idadeEm(nascimento, agora = Date.now()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(nascimento || ''))) return null
  const [ano, mes, dia] = nascimento.split('-').map(Number)
  const hoje = new Date(agora)
  let idade = hoje.getUTCFullYear() - ano
  const passouOAniversario = hoje.getUTCMonth() + 1 > mes
    || (hoje.getUTCMonth() + 1 === mes && hoje.getUTCDate() >= dia)
  if (!passouOAniversario) idade -= 1
  return idade < 0 ? null : idade
}

/* o título escolhido, só com o que o cartão precisa (o resto do TMDB não vai para o banco) */
export function tituloEscolhido(midia) {
  if (!midia?.chave) return null
  return {
    chave: String(midia.chave),
    tipo: midia.tipo === 'serie' ? 'serie' : 'filme',
    id: Number(midia.id) || 0,
    titulo: texto(midia.titulo, 120),
    ano: midia.ano ? String(midia.ano).slice(0, 4) : '',
    poster: midia.poster ? String(midia.poster).slice(0, 120) : '',
  }
}

/* uma lista de títulos escolhidos: só os válidos, sem repetir, até `max` */
function titulosEscolhidos(lista, max) {
  const vistos = new Set()
  return (Array.isArray(lista) ? lista : []).map(tituloEscolhido)
    .filter((t) => t && !vistos.has(t.chave) && vistos.add(t.chave))
    .slice(0, max)
}

/*
 * As listas do perfil (gêneros, filmes e séries da vida), do formato novo ou do antigo (um de
 * cada): perfil gravado antes das listas aparece com uma lista de um.
 */
export function listasDoPerfil(bruto = {}) {
  const generos = Array.isArray(bruto?.generos) ? bruto.generos : (bruto?.generoFavorito ?? null) !== null ? [bruto.generoFavorito] : []
  return {
    generos: [...new Set(generos.filter((g) => Number.isInteger(g)))].slice(0, MAX_GENEROS),
    filmes: titulosEscolhidos(Array.isArray(bruto?.filmes) ? bruto.filmes : [bruto?.filmeDaVida], MAX_FILMES_DA_VIDA),
    series: titulosEscolhidos(Array.isArray(bruto?.series) ? bruto.series : [bruto?.serieDaVida], MAX_SERIES_DA_VIDA),
  }
}

/* tudo que entra no perfil passa por aqui: corta, descarta lixo e nunca deixa undefined */
export function limparPerfil(bruto = {}, agora = Date.now()) {
  const nascimento = String(bruto.nascimento || '')
  const { generos, filmes, series } = listasDoPerfil(bruto)
  return {
    nome: texto(bruto.nome, LIMITE_NOME),
    sobrenome: texto(bruto.sobrenome, LIMITE_SOBRENOME),
    nascimento: nascimentoValido(nascimento, agora) ? nascimento : '',
    foto: typeof bruto.foto === 'string' && bruto.foto.startsWith('data:image/') ? bruto.foto : '',
    generos,
    filmes,
    series,
    // os de um só: o 1º de cada lista (quem ainda lê o formato antigo)
    generoFavorito: generos[0] ?? null,
    filmeDaVida: filmes[0] || null,
    serieDaVida: series[0] || null,
  }
}

/* o nome que o app mostra: o que a pessoa escreveu vence o que veio do Google */
export function nomeDeExibicao(perfil, usuario, conectado = true) {
  const proprio = [perfil?.nome, perfil?.sobrenome].filter(Boolean).join(' ').trim()
  if (proprio) return proprio
  if (usuario?.nome) return usuario.nome
  return conectado ? 'Conta Google' : 'Visitante'
}

/* a foto que o app mostra: a escolhida vence a do Google */
export const fotoDeExibicao = (perfil, usuario) => perfil?.foto || usuario?.foto || ''

/* quanto do perfil está preenchido — vira o "3 de 6" do cartão de ajuste (as listas contam se têm algum) */
export const CAMPOS_DO_PERFIL = ['nome', 'nascimento', 'foto', 'generos', 'filmes', 'series']
export const preenchidos = (perfil) => {
  const completo = { ...(perfil || {}), ...listasDoPerfil(perfil || {}) }
  return CAMPOS_DO_PERFIL.filter((c) => {
    const v = completo[c]
    return Array.isArray(v) ? v.length > 0 : v !== null && v !== undefined && v !== ''
  }).length
}
