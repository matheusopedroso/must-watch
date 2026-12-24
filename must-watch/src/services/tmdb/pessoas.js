/*
 Pessoas: filmografia, detalhes do ator/diretor e origem (local de nascimento).
*/
import { nomeLatino } from '@/utils/nomeLatino'
import { personagemPtBr } from '@/utils/personagem'
import { detalhesPessoaCache, tmdb } from './cliente.js'
import { comPosterPrimeiro, normalizar } from './formato.js'

/* Cache das filmografias já buscadas nesta sessão (por pessoa) */
const obrasCache = new Map()

/* Obras em que a pessoa atuou — filmes e séries, mais populares primeiro */
export async function obrasDoAtor(pessoaId) {
  const chaveCache = `ator:${pessoaId}`
  if (obrasCache.has(chaveCache)) return obrasCache.get(chaveCache)
  const d = await tmdb(`person/${pessoaId}/combined_credits`)
  const vistas = new Set()
  const obras = (d.cast || [])
    .filter((c) => c.media_type === 'movie' || c.media_type === 'tv')
    .map((c) => normalizar(c))
    .filter((m) => !vistas.has(m.chave) && vistas.add(m.chave))
    .sort((a, b) => b.popularidade - a.popularidade)
  const resultado = comPosterPrimeiro(obras)
  obrasCache.set(chaveCache, resultado)
  return resultado
}

/* Perfil completo de uma pessoa — usado pela tela dedicada do ator. */

const CATEGORIAS_CREDITO_PESSOA = {
  direcao: new Set(['Director', 'Creator', 'Co-Director', 'Assistant Director', 'Second Unit Director', 'Additional Second Unit Director']),
  producao: new Set(['Producer', 'Executive Producer', 'Co-Producer', 'Associate Producer', 'Line Producer', 'Supervising Producer', 'Consulting Producer', 'Co-Executive Producer', 'Unit Production Manager', 'Production Manager', 'Production Supervisor', 'Executive In Charge Of Production']),
  roteiro: new Set(['Writer', 'Screenplay', 'Story', 'Teleplay', 'Characters', 'Original Story', 'Adaptation', 'Novel']),
}

function categoriaDoCreditoCrew(job = '') {
  if (CATEGORIAS_CREDITO_PESSOA.direcao.has(job)) return 'direcao'
  if (CATEGORIAS_CREDITO_PESSOA.producao.has(job)) return 'producao'
  if (CATEGORIAS_CREDITO_PESSOA.roteiro.has(job)) return 'roteiro'
  return 'outros'
}

function ehParticipacaoComoSiMesmo(character = '') {
  return /^(himself|herself|themselves|self)(\s*[-–—:].*)?$/i.test(String(character).trim())
}

function agruparCreditosPessoa(creditos, tipo) {
  const grupos = new Map()
  for (const c of creditos) {
    const chave = `${c.media_type}:${c.id}`
    let grupo = grupos.get(chave)
    if (!grupo) {
      const midia = normalizar(c)
      grupo = {
        ...midia,
        personagem: null,
        funcoes: [],
      }
      grupos.set(chave, grupo)
    }

    if (tipo === 'atuacao' || tipo === 'eleMesmo') {
      if (c.character) {
        // traduz depois da separação atuação × si mesmo (que olha o texto original)
        const personagens = String(personagemPtBr(c.character)).split(' / ').filter(Boolean)
        grupo.personagem = [...new Set([...(grupo.personagem ? grupo.personagem.split(' / ') : []), ...personagens])].join(' / ') || null
      }
      if (c.media_type === 'tv') {
        grupo.episodios = Math.max(grupo.episodios || 0, Number(c.episode_count) || 0)
      }
    } else if (c.job && !grupo.funcoes.includes(c.job)) {
      grupo.funcoes.push(c.job)
    }
  }

  return [...grupos.values()]
    .map((obra) => ({
      ...obra,
      funcoes: obra.funcoes?.sort((a, b) => a.localeCompare(b, 'en')) || [],
    }))
    .sort((a, b) => b.popularidade - a.popularidade || String(b.ano || '').localeCompare(String(a.ano || '')))
}

/*
 * Local de nascimento, área e outros nomes de uma pessoa, para a importação da wiki: confirmar
 * dubladores (nascido no Brasil?) e achar o ator com nome em outro alfabeto (朝倉あき → "Aki Asakura").
 * 1 consulta leve por pessoa, em cache. { localNascimento, area, outrosNomes } ou null.
 */
const origemPessoaCache = new Map()
export function origemDaPessoa(pessoaId) {
  const id = Number(pessoaId)
  if (!id) return Promise.resolve(null)
  if (!origemPessoaCache.has(id)) {
    origemPessoaCache.set(id, tmdb(`person/${id}`, {}, 'en-US')
      // outros nomes: o nome principal da pessoa e os "também conhecido como" — o crédito da
      // obra pode vir pelo nome artístico ("Chespirito") e a wiki usar o civil ("Roberto Gómez Bolaños")
      .then((d) => ({
        nome: d?.name || '',
        foto: d?.profile_path || null,
        localNascimento: d?.place_of_birth || '',
        area: d?.known_for_department || '',
        outrosNomes: [d?.name, ...(Array.isArray(d?.also_known_as) ? d.also_known_as : [])].filter(Boolean),
      }))
      .catch(() => null))
  }
  return origemPessoaCache.get(id)
}

export async function detalhesAtor(pessoaId) {
  const id = Number(pessoaId)
  if (!Number.isFinite(id) || id <= 0) throw new Error('Pessoa inválida')
  if (detalhesPessoaCache.has(id)) return detalhesPessoaCache.get(id)

  const d = await tmdb(`person/${id}`, {
    append_to_response: 'combined_credits,external_ids',
  })

  let biografia = d.biography || ''
  if (!biografia) {
    try {
      const en = await tmdb(`person/${id}`, {}, 'en-US')
      biografia = en.biography || ''
    } catch {
      /* segue sem biografia */
    }
  }

  const creditos = (d.combined_credits || {})
  const cast = (creditos.cast || []).filter((c) => c.media_type === 'movie' || c.media_type === 'tv')
  const crew = (creditos.crew || []).filter((c) => c.media_type === 'movie' || c.media_type === 'tv')

  // Tudo é derivado do mesmo combined_credits: trocar de aba não dispara nenhuma chamada adicional.
  const atuacao = cast.filter((c) => !ehParticipacaoComoSiMesmo(c.character))
  const eleMesmo = cast.filter((c) => ehParticipacaoComoSiMesmo(c.character))

  const creditosPorCategoria = {
    atuacao: agruparCreditosPessoa(atuacao, 'atuacao'),
    eleMesmo: agruparCreditosPessoa(eleMesmo, 'eleMesmo'),
    direcao: agruparCreditosPessoa(crew.filter((c) => categoriaDoCreditoCrew(c.job) === 'direcao'), 'direcao'),
    producao: agruparCreditosPessoa(crew.filter((c) => categoriaDoCreditoCrew(c.job) === 'producao'), 'producao'),
    roteiro: agruparCreditosPessoa(crew.filter((c) => categoriaDoCreditoCrew(c.job) === 'roteiro'), 'roteiro'),
    outros: agruparCreditosPessoa(crew.filter((c) => categoriaDoCreditoCrew(c.job) === 'outros'), 'outros'),
  }

  // Mantém `obras` por compatibilidade com o restante da aplicação: agora representa atuação.
  const perfil = {
    id,
    nome: d.name || `Pessoa ${id}`,
    // 朝倉あき → "Aki Asakura" (os outros nomes do TMDB); null quando o nome já é latino
    nomeLatino: nomeLatino(d.name, d.also_known_as),
    foto: d.profile_path || null,
    biografia,
    departamento: d.known_for_department || 'Acting',
    nascimento: d.birthday || null,
    falecimento: d.deathday || null,
    localNascimento: d.place_of_birth || null,
    imdb: d.external_ids?.imdb_id || null,
    obras: creditosPorCategoria.atuacao,
    creditos: creditosPorCategoria,
  }
  detalhesPessoaCache.set(id, perfil)
  return perfil
}
