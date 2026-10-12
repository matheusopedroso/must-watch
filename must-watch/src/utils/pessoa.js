/*
 * A página de pessoa (PessoaView: ator, diretor, dublador), na parte que é só REGRA. Quem
 * carrega é composables/usePessoa.js; as ações de admin, composables/useAdminPessoa.js.
 * Testes em tests/pessoa.test.mjs.
 */

/* as abas válidas na URL (?aba=…): créditos do TMDB e as três de dublagem */
export const ABAS_PESSOA = ['atuacao', 'direcao', 'producao', 'roteiro', 'eleMesmo', 'outros', 'dubladores', 'dublados', 'titulos']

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
  return mesclada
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
 * Títulos dublados, Dubladores — entram logo depois de Atuação (ou no fim, sem Atuação).
 *   { rotulos, creditos, dublados, titulos, vozes }   (os três últimos: quantos de cada)
 */
export function abasDaPessoa({ rotulos, creditos = {}, dublados = 0, titulos = 0, vozes = 0 }) {
  const abas = Object.entries(rotulos)
    .map(([id, rotulo]) => ({ id, rotulo, total: creditos[id]?.length || 0 }))
    .filter((aba) => aba.total)
  const abasDublagem = [
    dublados && { id: 'dublados', rotulo: 'Atores dublados', total: dublados },
    titulos && { id: 'titulos', rotulo: 'Títulos dublados', total: titulos },
    vozes && { id: 'dubladores', rotulo: 'Dubladores', total: vozes },
  ].filter(Boolean)
  const atuacao = abas.findIndex((aba) => aba.id === 'atuacao')
  if (atuacao >= 0) abas.splice(atuacao + 1, 0, ...abasDublagem)
  else abas.push(...abasDublagem)
  return abas
}

/* ─── admin ────────────────────────────────────────────────────────────────── */

/* as opções do "⋮" de admin ao lado do nome (ModalAcoes) */
export function opcoesAdminPessoa({ desativada = false, semTmdb = false, dublagens = 0 } = {}) {
  return [
    { id: 'editar', icone: 'editar', rotulo: 'Editar', descricao: 'Foto, biografia, datas e perfil de dublador' },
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
      id: 'excluir', icone: 'excluir', rotulo: 'Excluir dublador',
      descricao: 'Dublador que não existe, criado por engano; não dá para desfazer', perigo: true,
    },
  ].filter(Boolean)
}

/* ─── datas ────────────────────────────────────────────────────────────────── */

/* "12 de mar. de 1965" a partir de "1965-03-12"; data incompleta volta como veio */
export function formatarData(data) {
  if (!data) return ''
  const [ano, mes, dia] = data.split('-').map(Number)
  if (!ano || !mes || !dia) return data
  return new Date(ano, mes - 1, dia).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' })
}
