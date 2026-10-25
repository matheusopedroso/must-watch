/*
 * A vitrine (a "/" de quem ainda não está no beta, views/VitrineView.vue): os textos dos recursos
 * e as escolhas do que mostrar, a partir de dados que o app já lê de graça ou quase:
 *   vozes   ← a lista de dubladores (stores/dubladores: índice de 1–2 documentos, cache de 1 dia)
 *   títulos ← "Em alta" do TMDB cruzado com indices/obrasDubladas (1 documento, cache de 1 dia)
 * Os mesmos RECURSOS vão no HTML do servidor (utils/paginaServidor.js → htmlDaVitrine), para o
 * Google ler a apresentação sem rodar o app. Só regra; testes em tests/vitrine.test.mjs.
 */
import { temDublagem } from './vozes.js'

export const TITULO_VITRINE = 'Quem dá voz aos seus filmes e séries'
// o fim do título que troca no topo da vitrine (o <h1> e o HTML do servidor ficam com o TITULO_VITRINE)
export const PALAVRAS_VITRINE = ['filmes e séries', 'animes', 'desenhos', 'personagens favoritos']
export const SUBTITULO_VITRINE = 'Descubra o que assistir, onde assistir e quem dubla cada personagem. Acompanhe suas séries, monte listas e conheça as vozes brasileiras por trás de quem você vê na tela.'

/* os recursos, cada um com o ícone do app (utils/icones.js) */
export const RECURSOS = [
  { icone: 'microfone', titulo: 'Quem dubla quem', texto: 'Em cada filme e série, o elenco de dublagem por personagem, temporada e estúdio, com a ficha completa: direção de dublagem e tradução.' },
  { icone: 'trocar', titulo: 'Redublagens lado a lado', texto: 'Títulos com mais de uma dublagem brasileira: compare as vozes de cada versão, personagem por personagem.' },
  { icone: 'sino', titulo: 'Siga suas vozes favoritas', texto: 'Siga dubladores e saiba quando uma voz que você gosta aparece num título novo.' },
  { icone: 'assistir', titulo: 'Onde assistir no Brasil', texto: 'Os streamings de cada título, o que está grátis, a Pluto TV ao vivo e clássicos em domínio público para ver na hora.' },
  { icone: 'relogio', titulo: 'Acompanhe suas séries', texto: 'Episódio novo, continuar de onde parou e quanto falta para terminar, sem planilha.' },
  { icone: 'estrela', titulo: 'Listas, notas e retrospectiva', texto: 'Monte listas, avalie o título e a dublagem, e veja no fim do ano tudo o que você assistiu.' },
]

/* os links da apresentação (as páginas abertas a quem não tem conta) */
export const PAGINAS_ABERTAS = [
  { para: '/dubladores', rotulo: 'Dubladores' },
  { para: '/estudios', rotulo: 'Estúdios de dublagem' },
  { para: '/redublagens', rotulo: 'Redublagens' },
  { para: '/premios', rotulo: 'Premiações' },
  { para: '/sobre', rotulo: 'Sobre o Must Watch' },
]

/* as abas do topo do visitante (components/app/TopoVisitante.vue): o mesmo desenho das abas de
   quem tem conta, com as páginas abertas no lugar — nomes curtos, que cabem no vidro do topo */
export const ABAS_VISITANTE = [
  { id: 'inicio', para: '/', rotulo: 'Início', icone: 'inicio' },
  { id: 'dubladores', para: '/dubladores', rotulo: 'Dubladores', icone: 'microfone' },
  { id: 'estudios', para: '/estudios', rotulo: 'Estúdios', icone: 'estudio' },
  { id: 'redublagens', para: '/redublagens', rotulo: 'Redublagens', icone: 'trocar' },
  { id: 'premios', para: '/premios', rotulo: 'Premiações', icone: 'trofeu' },
]

/* as vozes da vitrine: as com mais títulos, com foto primeiro (o cartão sem rosto chama menos) */
export function vozesEmDestaque(lista = [], maximo = 12) {
  return [...lista]
    .filter((d) => d?.id && d?.nome && Number(d.obras) > 0)
    .sort((a, b) => Number(Boolean(b.foto)) - Number(Boolean(a.foto)) || Number(b.obras) - Number(a.obras))
    .slice(0, maximo)
}

/* os títulos em alta que têm a dublagem cadastrada no app (só filme e série, com pôster) */
export function titulosDublados(emAlta = [], dubladas = new Set(), maximo = 12) {
  return emAlta
    .filter((m) => m?.poster && (m.tipo === 'filme' || m.tipo === 'serie') && temDublagem(dubladas, m))
    .slice(0, maximo)
}

/* os pôsteres do fundo do topo: os dublados primeiro, completando com os outros em alta */
export function posteresDoFundo(emAlta = [], dubladas = new Set(), quantos = 18) {
  const comPoster = emAlta.filter((m) => m?.poster)
  const dublados = comPoster.filter((m) => temDublagem(dubladas, m))
  const resto = comPoster.filter((m) => !temDublagem(dubladas, m))
  return [...dublados, ...resto].slice(0, quantos).map((m) => m.poster)
}

/* { dubladas: Set, dubladores: [{ obras, estudios }] } → os números do app; 0 = ainda não carregou */
export function numerosDaVitrine({ dubladas = new Set(), dubladores = [] } = {}) {
  const estudios = new Set()
  for (const d of dubladores) for (const e of d?.estudios || []) if (e) estudios.add(String(e).toLowerCase())
  return {
    titulos: dubladas?.size || 0,
    vozes: dubladores.filter((d) => Number(d?.obras) > 0).length,
    estudios: estudios.size,
  }
}

/* 6012 → "6 mil"; 3491 → "3,4 mil"; 812 → "812" (arredonda para baixo: "mais de") */
export function numeroRedondo(n = 0) {
  const v = Number(n) || 0
  if (v < 1000) return String(v)
  const mil = Math.floor(v / 100) / 10
  return `${mil.toLocaleString('pt-BR', { maximumFractionDigits: mil >= 10 ? 0 : 1 })} mil`
}
