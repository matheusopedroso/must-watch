/*
 * A página de pessoa (PessoaView: ator, diretor, dublador), na parte que é só REGRA. Quem
 * carrega é composables/usePessoa.js; as ações de admin, composables/useAdminPessoa.js.
 * Testes em tests/pessoa.test.mjs.
 */
import { dataCurta } from '@/utils/midia'

/* as abas válidas na URL (?aba=…): créditos do TMDB e as três de dublagem */
export const ABAS_PESSOA = ['atuacao', 'direcao', 'producao', 'roteiro', 'eleMesmo', 'outros', 'dubladores', 'dublados', 'titulos', 'dirDublagem', 'traducao']
/* as duas seções da página (?secao=…), como Detalhes | Elenco no título; as abas acima ficam em Trabalhos */
export const SECOES_PESSOA = ['detalhes', 'trabalhos']

/* ─── TMDB + complemento local ─────────────────────────────────────────────── */

export const CAMPOS_COMPLEMENTO = ['foto', 'biografia', 'localNascimento', 'nascimento', 'falecimento']

/*
 * A pessoa como a tela mostra: o TMDB prevalece e o complemento preenche o que falta — exceto
 * nos campos marcados como "Meu" (`sobrepor`), onde o dado local ganha do TMDB.
 */
export function mesclarPessoa(base, complemento) {
  if (!base) return null
  const extra = complemento || {}
  const sobrepor = extra.sobrepor || []
  const mesclada = { ...base }
  for (const campo of CAMPOS_COMPLEMENTO) {
    mesclada[campo] = (sobrepor.includes(campo) && extra[campo]) || base[campo] || extra[campo] || null
  }
  // situação escolhida por você (e diferente de falecido) esconde a data de falecimento do TMDB
  if (sobrepor.includes('situacao') && extra.situacao && extra.situacao !== 'falecido') mesclada.falecimento = null
  if (base.local) mesclada.nome = extra.nome || base.nome
  // nome corrigido à mão ("Meu"): ganha do TMDB (grafia brasileira, nome artístico)
  else if (sobrepor.includes('nome') && extra.nome) mesclada.nome = extra.nome
  // os créditos (Wikipédia, Dublagem Wiki, autor da foto) só valem quando a página mostra o texto/foto do complemento
  mesclada.origemBiografia = mesclada.biografia && mesclada.biografia === extra.biografia ? extra.origemBiografia || null : null
  mesclada.creditoFoto = mesclada.foto && mesclada.foto === extra.foto ? extra.creditoFoto || null : null
  mesclada.origemFoto = mesclada.foto && mesclada.foto === extra.foto ? extra.origens?.foto || null : null
  mesclada.biografia = limparBiografia(mesclada.biografia) || null
  return mesclada
}

/*
 * Biografia sem as sobras de marcação da wiki: a abertura de algumas páginas emenda no
 * começo de uma tabela ou de abas ("… Drummond. |- |Dublagem=") — tudo dali em diante sai.
 * O leitor da wiki (services/dublagemWiki/perfis.js) já para antes; isto limpa as já salvas.
 * As quebras de parágrafo ficam.
 */
export function limparBiografia(texto) {
  return String(texto || '')
    .replace(/\s*(?:\|-|\{\||<tabber|\|[^\s|=]{1,40}=)[\s\S]*$/i, '')
    .replace(/[^\S\n]+/g, ' ')        // espaços repetidos viram um…
    .replace(/ ?\n[\s]*\n\s*/g, '\n\n') // …mas os parágrafos ficam (a aba Detalhes mostra com pre-line)
    .replace(/ ?\n ?/g, '\n')
    .trim()
}

/* idade completa entre duas datas "AAAA-MM-DD" (até hoje, sem a segunda); null se não der (ou se uma for só o ano) */
export function idadeDe(nascimento, ate = null, hoje = new Date()) {
  const [a, m, d] = String(nascimento || '').split('-').map(Number)
  if (!a || !m || !d) return null
  if (ate && !/^\d{4}-\d{2}-\d{2}/.test(String(ate))) return null // só o ano: textoIdade
  const fim = ate ? new Date(...String(ate).split('-').map((n, i) => (i === 1 ? Number(n) - 1 : Number(n)))) : hoje
  if (Number.isNaN(fim.getTime())) return null
  let idade = fim.getFullYear() - a
  if (fim.getMonth() + 1 < m || (fim.getMonth() + 1 === m && fim.getDate() < d)) idade--
  return idade >= 0 && idade < 130 ? idade : null
}

/*
 * A idade em texto, também quando uma das datas é só o ano ("1995", comum no falecimento):
 *   datas completas → "75 anos"; só o ano em alguma → "74 ou 75 anos" (depende do dia); null se não der
 */
export function textoIdade(nascimento, ate = null, hoje = new Date()) {
  const exata = idadeDe(nascimento, ate, hoje)
  if (exata !== null) return `${exata} anos`
  const anoNasc = Number(/^(\d{4})/.exec(String(nascimento || ''))?.[1])
  const anoFim = ate ? Number(/^(\d{4})/.exec(String(ate))?.[1]) : hoje.getFullYear()
  if (!anoNasc || !anoFim) return null
  const maior = anoFim - anoNasc
  if (maior <= 0 || maior >= 130) return null
  return `${maior - 1} ou ${maior} anos`
}

/*
 * A linha discreta embaixo do nome, em vez de rótulos em caixa-alta:
 *   ["Nasceu em 10 de dez. de 1986 · 39 anos", "Rio de Janeiro, RJ"]
 *   ["10 de jan. de 1940 – 2 de mar. de 2015 · 75 anos", …]
 */
export function linhaDaPessoa(pessoa, hoje = new Date()) {
  const p = pessoa || {}
  const partes = []
  const idade = textoIdade(p.nascimento, p.falecimento, hoje)
  const comIdade = (texto) => (idade ? `${texto} · ${idade}` : texto)
  if (p.nascimento && p.falecimento) partes.push(comIdade(`${dataCurta(p.nascimento)} – ${dataCurta(p.falecimento)}`))
  else if (p.nascimento) partes.push(comIdade(`Nasceu em ${dataCurta(p.nascimento)}`))
  else if (p.falecimento) partes.push(`Faleceu em ${dataCurta(p.falecimento)}`)
  if (p.localNascimento) partes.push(p.localNascimento)
  return partes
}

/*
 * Os dados do topo da página da pessoa em colunas com rótulo (como "NASCIMENTO / 11 de jun. de
 * 1943 (83 anos)") → [{ rotulo, valor }]. Os números da carreira ficam na ficha (utils/detalhesPessoa.js).
 */
export function dadosDaPessoa(pessoa, hoje = new Date()) {
  const p = pessoa || {}
  const dados = []
  const idade = textoIdade(p.nascimento, p.falecimento, hoje)
  const comIdade = (texto) => (idade ? `${texto} (${idade})` : texto)
  if (p.nascimento) dados.push({ rotulo: 'Nascimento', valor: p.falecimento ? dataCurta(p.nascimento) : comIdade(dataCurta(p.nascimento)) })
  if (p.falecimento) dados.push({ rotulo: 'Falecimento', valor: p.nascimento ? comIdade(dataCurta(p.falecimento)) : dataCurta(p.falecimento) })
  if (p.localNascimento) dados.push({ rotulo: 'Local de nascimento', valor: p.localNascimento })
  return dados
}

/* ─── situação ─────────────────────────────────────────────────────────────── */

export const ROTULO_SITUACAO = { ativo: 'Em atividade', aposentado: 'Aposentado', falecido: 'Falecido' }

/*
 * A situação: a escolha marcada como "Meu" prevalece; senão, falecido pela data; senão a
 * situação escolhida (complemento ou perfil antigo de dublador); senão, em atividade.
 */
export function situacaoDaPessoa(pessoa, complemento, perfil) {
  const extra = complemento || {}
  const p = perfil || {}
  if (extra.sobrepor?.includes('situacao') && extra.situacao) return extra.situacao
  if (pessoa?.falecimento) return 'falecido'
  return extra.situacao || p.situacao || (p.falecido === true ? 'falecido' : null) || 'ativo'
}

/* ─── abas ─────────────────────────────────────────────────────────────────── */

/* os rótulos das abas de crédito, na ordem das abas: o papel da página vem primeiro */
export function rotulosDeCreditos(ehDiretor) {
  return {
    ...(ehDiretor ? { direcao: 'Direção', atuacao: 'Atuação' } : { atuacao: 'Atuação', direcao: 'Direção' }),
    producao: 'Produção',
    roteiro: 'Roteiro',
    eleMesmo: 'Ele mesmo',
    outros: 'Outros',
  }
}

/*
 * As abas que aparecem (só as que têm algo), com o total. As de dublagem — Atores dublados,
 * Títulos dublados, Dubladores, Direção de dublagem, Tradução — entram logo depois de Atuação
 * (ou no fim, sem Atuação).
 *   { rotulos, creditos, dublados, titulos, vozes, dirDublagem, traducao }   (os cinco últimos: quantos de cada)
 */
export function abasDaPessoa({ rotulos, creditos = {}, dublados = 0, titulos = 0, personagens = 0, vozes = 0, dirDublagem = 0, traducao = 0 }) {
  const abas = Object.entries(rotulos)
    .map(([id, rotulo]) => ({ id, rotulo, total: creditos[id]?.length || 0 }))
    .filter((aba) => aba.total)
  const abasDublagem = [
    dublados && { id: 'dublados', rotulo: 'Atores dublados', total: dublados },
    titulos && { id: 'titulos', rotulo: 'Títulos dublados', total: titulos },
    // os personagens que ele dublou (utils/personagensDaObra.js → personagensDoDublador)
    personagens && { id: 'personagens', rotulo: 'Personagens', total: personagens },
    vozes && { id: 'dubladores', rotulo: 'Dubladores', total: vozes },
    dirDublagem && { id: 'dirDublagem', rotulo: 'Direção de dublagem', total: dirDublagem },
    traducao && { id: 'traducao', rotulo: 'Tradução', total: traducao },
  ].filter(Boolean)
  const atuacao = abas.findIndex((aba) => aba.id === 'atuacao')
  if (atuacao >= 0) abas.splice(atuacao + 1, 0, ...abasDublagem)
  else abas.push(...abasDublagem)
  return abas
}

/* ─── admin ────────────────────────────────────────────────────────────────── */

/* as opções do "⋮" de admin ao lado do nome (ModalAcoes) */
export function opcoesAdminPessoa({ desativada = false, semTmdb = false, dublagens = 0, semAtor = 0 } = {}) {
  return [
    // dublagens que o "Trocar imagem" gravou sem o ator (services/consertarPersonagens.js)
    semAtor > 0 && {
      id: 'consertar-personagens', icone: 'reportar', rotulo: `Consertar personagens sumidos (${semAtor})`,
      descricao: 'Obras sem o nome do ator e do personagem: regrava com o elenco do TMDB',
    },
    { id: 'editar', icone: 'editar', rotulo: 'Editar', descricao: 'Foto, biografia, datas e perfil de dublador' },
    dublagens && {
      id: 'abordar', icone: 'envelope', rotulo: 'Abordar',
      descricao: 'Abre Divulgação → Contatos com este dublador, para escrever a mensagem',
    },
    {
      id: 'desativar',
      icone: 'desativar',
      rotulo: desativada ? 'Reativar nas buscas' : 'Desativar nas buscas',
      descricao: desativada ? 'Volta a aparecer nas buscas de dublador' : 'Some das buscas de dublador (homônimo, duplicado)',
    },
    !semTmdb && { id: 'sincronizar', icone: 'sincronizar', rotulo: 'Sincronizar dados', descricao: 'Busca nome e foto no TMDB e atualiza as dublagens' },
    !semTmdb && dublagens && {
      id: 'nao-dublador', icone: 'nao-dublador', rotulo: 'Não é dublador',
      descricao: 'Ator ligado por engano: as dublagens vão para uma pessoa do app com o mesmo nome',
    },
    dublagens && {
      id: 'transferir', icone: 'trocar', rotulo: 'Transferir dublagens',
      descricao: 'Passar dublagens para outra pessoa (ex.: homônimo errado na importação)',
    },
    dublagens && {
      id: 'excluir', icone: 'excluir', rotulo: 'Excluir dublador',
      descricao: 'Dublador que não existe, criado por engano; não dá para desfazer', perigo: true,
    },
  ].filter(Boolean)
}

/* ─── datas ────────────────────────────────────────────────────────────────── */

/* "12 de mar. de 1965" (a mesma de todo o app: utils/midia.js) */
export { dataCurta as formatarData } from '@/utils/midia'

/*
 * O "Mais" da página da pessoa (ModalAcoes), como o "⋮ Mais" da página do título: o que não
 * precisa estar à vista. Seguir, Apoiar, Compartilhar, Reportar e (admin) Editar ficam na linha.
 * Vazio = o "Mais" nem aparece. `podeGerarImagem`: tem o cartão do dublador (utils/cartaoDublador.js).
 */
export function opcoesMaisDaPessoa(pessoa, { podeGerarImagem = false } = {}) {
  if (!pessoa) return []
  return [
    podeGerarImagem && {
      id: 'imagem', icone: 'imagem', rotulo: 'Gerar imagem',
      descricao: 'A voz, os números da carreira e os títulos que você viu, numa imagem para postar',
    },
    pessoa.imdb && { id: 'imdb', icone: 'externo', rotulo: 'Ver no IMDb', descricao: 'Filmografia completa e curiosidades' },
  ].filter(Boolean)
}
export const linkImdbDaPessoa = (pessoa) => (pessoa?.imdb ? `https://www.imdb.com/name/${pessoa.imdb}/` : null)
