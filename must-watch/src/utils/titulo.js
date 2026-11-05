/*
 * A página do título (DetalhesView), na parte que é só regra: a linha de metadados, o link do
 * IMDb e a cor da nota do Metacritic. Testes em tests/titulo.test.mjs.
 */
import { formatarDuracao, plural } from '@/utils/midia'
import { filmeDoAcervo } from './dominioPublico.js'

/* "2021 · 3 temporadas · 30 episódios · 45 min por ep." — ou "2019 · 2h 10min" no filme */
/* `curto` (o banner do título): série só com ano e temporadas, sem episódios e duração por ep. */
export function metaDoTitulo(m, { curto = false } = {}) {
  if (!m) return []
  const itens = []
  if (m.ano) itens.push(m.ano)
  if (m.tipo === 'serie') {
    itens.push(m.temporadas ? plural(m.temporadas, 'temporada', 'temporadas') : 'Série')
    if (curto) return itens
    if (m.episodios) itens.push(plural(m.episodios, 'episódio', 'episódios'))
  }
  const dur = formatarDuracao(m.duracao)
  if (dur) itens.push(m.tipo === 'serie' ? `${dur} por ep.` : dur)
  return itens
}

/* o título no IMDb; sem o id, a busca pelo nome */
export const linkImdb = (m) => (m?.imdb
  ? `https://www.imdb.com/title/${m.imdb}/`
  : `https://www.imdb.com/find/?q=${encodeURIComponent(m?.titulo ?? '')}`)

/* cores do Metacritic: verde (61+), amarelo (40–60), vermelho (até 39) */
export const corMetacritic = (v) => (v >= 61 ? 'boa' : v >= 40 ? 'media' : 'ruim')

/* notas externas que não vieram (erro ao buscar): a linha some em vez de ficar carregando */
export const NOTAS_VAZIAS = { notaImdb: null, rottenTomatoes: null, metacritic: null, premios: null }

/* os links para fora do app: IMDb, o guia de pais do IMDb e o Letterboxd (só filme) */
export function linksExternos(m) {
  return {
    imdb: linkImdb(m),
    guia: m?.imdb ? `https://www.imdb.com/title/${m.imdb}/parentalguide` : '',
    letterboxd: m?.tipo === 'filme' ? `https://letterboxd.com/tmdb/${m.id}/` : '',
  }
}

/*
 * As opções do "⋮ Mais" (ModalAcoes): o que não cabe na linha de ações. As ligadas (`ativa`)
 * acendem o próprio botão "Mais", como as outras ações ligadas.
 *   estado: { midia, podeGerarImagem, pausada, escondido, ehAdmin }
 */
export function opcoesMaisAcoes({ midia: m, podeGerarImagem = false, pausada = false, escondido = false, ehAdmin = false, maratona = null, visto = null } = {}) {
  if (!m) return []
  const serie = m.tipo === 'serie'
  return [
    podeGerarImagem && {
      id: 'imagem',
      icone: 'imagem',
      rotulo: 'Gerar imagem',
      descricao: serie ? 'Uma imagem do seu progresso nesta série para postar' : 'Uma imagem deste filme para postar',
    },
    // maratona: null = não dá (sem conta); 'nova' | 'tem' (o plano desta série já existe)
    serie && maratona && {
      id: 'maratona',
      icone: 'calendario',
      ativa: maratona === 'tem',
      rotulo: maratona === 'tem' ? 'Plano de maratona' : 'Fazer um plano de maratona',
      descricao: maratona === 'tem' ? 'Editar ou apagar o seu plano' : 'Terminar até uma data, com um aviso por dia do que ver',
    },
    serie && (pausada
      ? { id: 'retomar', icone: 'pausar', ativa: true, rotulo: 'Série pausada', descricao: 'Tocar retoma: volta para o Continuar Assistindo e "Suas estreias"' }
      : { id: 'pausar', icone: 'pausar', rotulo: 'Pausar série', descricao: 'Sai do Continuar Assistindo e de "Suas estreias" até você retomar' }),
    // filme já visto: mais uma vez (utils/revisoes.js) — o Assistido, tocado de novo, tira
    m.tipo === 'filme' && visto && { id: 'vi-de-novo', icone: 'visto-circulo', rotulo: 'Vi de novo', descricao: 'Conta mais uma vez, com a data de hoje' },
    m.imdb && { id: 'imdb', icone: 'externo', rotulo: 'Ver no IMDb', descricao: 'Notas, elenco completo e curiosidades' },
    m.imdb && { id: 'guia', icone: 'externo', rotulo: 'Guia de pais (IMDb)', descricao: 'Violência, linguagem e outros conteúdos, em detalhe' },
    m.tipo === 'filme' && { id: 'letterboxd', icone: 'externo', rotulo: 'Avaliar no Letterboxd', descricao: 'Abrir o filme no Letterboxd' },
    escondido
      ? { id: 'mostrar', icone: 'visto', ativa: true, rotulo: 'Escondido das sugestões', descricao: 'Tocar desfaz: volta a aparecer nas grades, faixas e no sorteio' }
      : { id: 'esconder', icone: 'ocultar', rotulo: 'Não me mostre este', descricao: 'Some das sugestões. Continua abrindo por link e pela busca' },
    ehAdmin && { id: 'pluto', icone: 'assistir', rotulo: 'Canal fixo na Pluto TV', descricao: 'Admin: título com canal próprio, sempre no ar' },
    ehAdmin && filmeDoAcervo(m?.chave)?.video && { id: 'legenda', icone: 'texto', rotulo: 'Legenda em português', descricao: 'Admin: enviar ou acertar a legenda deste clássico' },
  ].filter(Boolean)
}

/* a situação da série, em português (o TMDB manda em inglês); desconhecida, nada */
export const STATUS_SERIE = {
  'Returning Series': 'Em exibição',
  Ended: 'Finalizada',
  Canceled: 'Cancelada',
  'In Production': 'Em produção',
  Planned: 'Anunciada',
}
export const statusDaSerie = (status) => STATUS_SERIE[status] || null
