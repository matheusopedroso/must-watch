/*
 * Dubladores (lista /dubladores e ações de admin sobre um dublador), na parte que é só REGRA:
 * quem aparece em cada filtro, os textos do cartão, o menu "⋮" e as mensagens das ações.
 * As confirmações e avisos de excluir são os mesmos na lista e na página da pessoa
 * (composables/useAdminPessoa.js). Testes em tests/dubladores.test.mjs.
 */
import { plural } from '@/utils/midia'
import { naoEhNomeDePessoa } from '@/utils/nomeDePessoa'

/* para todos: "Em memória" são os que faleceram (o índice marca: utils/indiceBusca.js → marcaDeFalecimento) */
export const FILTROS_DUBLADORES = [
  { id: 'todos', rotulo: 'Todos' },
  { id: 'memoria', rotulo: 'Em memória' },
]

/* o admin vê também os de manutenção */
export const FILTROS_ADMIN = [
  ...FILTROS_DUBLADORES,
  { id: 'semTmdb', rotulo: 'Sem TMDB' },
  { id: 'desativados', rotulo: 'Desativados' },
  // nome que não é de gente ("05", "1.01", "A identificar"; utils/nomeDePessoa.js): para excluir pelo "⋮"
  { id: 'suspeitos', rotulo: 'Suspeitos' },
  // nome igual ou com 1 letra de diferença de quem tem mais títulos (utils/dubladorParecido.js): "Juntar"
  { id: 'parecidos', rotulo: 'Parecidos' },
  // 0 títulos no índice da Busca (sobras de transferências): "Limpar sem obras…" confere e apaga (utils/limparSemObras.js)
  { id: 'semObras', rotulo: 'Sem obras' },
  // amostra de voz (indices/amostrasVoz): para subir os áudios de quem ainda não tem
  { id: 'comVoz', rotulo: 'Com voz' },
  { id: 'semVoz', rotulo: 'Sem voz' },
]

/* quem aparece: desativado nunca para o público; o admin filtra por sem TMDB, desativados ou suspeitos */
// temVoz: tem áudio (só YouTube conta como sem: o cartão toca só áudio)
export function apareceNaLista({ ehAdmin, filtro, desativado, semTmdb, suspeito = false, parecido = false, falecido = false, temVoz = false, semObras = false }) {
  if (filtro === 'memoria' && !falecido) return false
  if (!ehAdmin) return !desativado
  if (filtro === 'semTmdb') return semTmdb
  if (filtro === 'desativados') return desativado
  if (filtro === 'suspeitos') return suspeito
  if (filtro === 'parecidos') return parecido
  if (filtro === 'semObras') return semObras
  if (filtro === 'comVoz') return temVoz && !desativado
  if (filtro === 'semVoz') return !temVoz && !desativado
  return true
}

/* "12 títulos" e "Estúdio A, Estúdio B — Título 1 · Título 2" */
export const detalheDoDublador = (d) => plural(d.obras, 'título', 'títulos')
export const resumoDoDublador = (d) => [d.estudios.join(', '), d.titulos.join(' · ')].filter(Boolean).join(' — ')

/* o "⋮" de admin de um cartão da lista (ModalAcoes) */
export function opcoesDoDublador(d, { semTmdb = false, temBiografia = false, juntarCom = null } = {}) {
  if (!d) return []
  return [
    // os dois lado a lado antes de decidir (components/admin/ModalCompararDubladores.vue)
    juntarCom && {
      id: 'comparar',
      icone: 'olho',
      rotulo: `Comparar com ${juntarCom.nome}`,
      descricao: 'Fotos, títulos, estúdios e as pistas de que são (ou não) a mesma pessoa, lado a lado',
    },
    // duplicado com o nome escrito errado: as dublagens vão para quem tem mais títulos
    juntarCom && {
      id: 'juntar',
      icone: 'trocar',
      rotulo: `Juntar com ${juntarCom.nome}`,
      descricao: `${detalheDoDublador(d)} passa para ${juntarCom.nome} (${detalheDoDublador(juntarCom)}) e este cadastro sai da lista`,
    },
    // conferiu e são duas pessoas: o par sai do filtro Parecidos de vez
    juntarCom && {
      id: 'nao-mesma',
      icone: 'fechar',
      rotulo: `Não é ${juntarCom.nome}`,
      descricao: 'São pessoas diferentes: o par não aparece mais em Parecidos (nada é apagado)',
    },
    // as amostras de voz sem sair da lista (o mesmo modal da página: subir áudio, YouTube ou puxar da wiki)
    { id: 'voz', icone: 'microfone', rotulo: 'Subir áudio', descricao: 'Abre as amostras de voz: arquivo, YouTube ou puxar da Dublagem Wiki' },
    { id: 'wiki', icone: 'wiki', rotulo: 'Completar pela wiki', descricao: 'Preenche só o que falta (foto, biografia, datas) pela página com o mesmo nome' },
    {
      id: 'descricao',
      icone: 'texto',
      rotulo: 'Gerar descrição',
      descricao: temBiografia
        ? 'Substitui a biografia atual por um texto com os trabalhos cadastrados'
        : 'Monta a biografia com os trabalhos cadastrados (atores, títulos e estúdios)',
    },
    {
      id: 'sincronizar',
      icone: 'sincronizar',
      rotulo: 'Sincronizar dados',
      descricao: semTmdb ? 'Sem página no TMDB para sincronizar' : 'Busca nome e foto no TMDB e atualiza as dublagens',
      desativado: semTmdb,
    },
    !semTmdb && {
      id: 'nao-dublador',
      icone: 'nao-dublador',
      rotulo: 'Não é dublador',
      descricao: 'Ator ligado por engano: as dublagens vão para uma pessoa do app com o mesmo nome',
    },
    { id: 'excluir', icone: 'excluir', rotulo: 'Excluir dublador', descricao: `Sai de ${detalheDoDublador(d)}; não dá para desfazer`, perigo: true },
  ].filter(Boolean)
}

/* ─── mensagens ────────────────────────────────────────────────────────────── */

const ROTULOS_CAMPOS = { foto: 'foto', biografia: 'biografia', nascimento: 'nascimento', localNascimento: 'local', situacao: 'situação', falecimento: 'falecimento' }

/* o aviso depois de "Completar pela wiki" (pessoas.completarPelaWiki) */
export function avisoDaWiki(nome, r) {
  if (r?.status === 'completado') return `${nome}: ${r.campos.map((c) => ROTULOS_CAMPOS[c] || c).join(', ')} pela wiki ✓`
  if (r?.status === 'nada-novo') return `${nome}: nada novo na wiki`
  return `Sem página "${nome}" na wiki. Para outra grafia, use Editar na página do dublador.`
}

/* a confirmação de excluir um dublador de todas as dublagens (ui.confirmar) */
export const confirmarExclusao = ({ nome, total, semTmdb }) => ({
  grupo: 'Dublador',
  titulo: `Excluir ${nome} das dublagens?`,
  // "Por confirmar", "Por identificar"… não é gente: o ator vira "sem dublador identificado" (como na importação)
  mensagem: naoEhNomeDePessoa(nome)
    ? `"${nome}" não é uma pessoa: é a wiki dizendo que ninguém identificou a voz. Sai de ${plural(total, 'dublagem', 'dublagens')} e do índice de dubladores, e os atores ficam como "sem dublador identificado" — a página dos títulos continua igual. Não dá para desfazer.`
    : `Ele sai de ${plural(total, 'dublagem', 'dublagens')} e do índice de dubladores${semTmdb ? ', e some da busca' : ''}. Os atores ficam sem esse dublador. Não dá para desfazer.`,
  confirmar: 'Excluir',
  perigo: true,
})

export const avisoExcluido = (nome, total) => `${nome} excluído de ${plural(total, 'dublagem', 'dublagens')}`

/* o resumo do cartão no filtro "Parecidos": com quem ele parece */
export const resumoDoParecido = (alvo) => (alvo ? `Parecido com ${alvo.nome} (${detalheDoDublador(alvo)})` : '')

/* a ordem da tela de Dubladores: a mesma dos Estúdios (utils/ordemPorTitulos.js) */
export { ORDENS_POR_TITULOS as ORDENS_DUBLADORES, ordenarPorTitulos as ordenarDubladores } from './ordemPorTitulos'
import { semAcentoMinusculo } from '@/utils/texto'

/* ─── busca por personagem na tela de Dubladores ("Goku" acha quem dubla o Goku) ─── */

const semAcento = (v) => semAcentoMinusculo(v).trim()

/*
 * Os personagens achados (utils/personagens.js → personagensDaBusca: já vêm na ordem certa) →
 * Map id do dublador → { personagem, titulo }: o primeiro papel de cada voz.
 */
export function vozesDosPersonagens(papeis = []) {
  const vozes = new Map()
  for (const p of papeis) {
    for (const v of p?.vozes || []) {
      const id = String(v?.id ?? '')
      if (id && !vozes.has(id)) vozes.set(id, { personagem: p.personagem, titulo: p.obra?.titulo || '' })
    }
  }
  return vozes
}

/* a ordem com busca: o nome bate → quem dubla o personagem → o resto (título ou estúdio) */
export function prioridadeNaBusca(d, palavras, vozes) {
  const nome = semAcento(d?.nome)
  if (palavras.every((p) => nome.includes(p))) return 0
  return vozes?.has(String(d?.id)) ? 1 : 2
}

/* a linha embaixo do nome: "Voz de Goku · Dragon Ball Z" */
export const linhaDoPersonagem = (papel) => (papel ? [`Voz de ${papel.personagem}`, papel.titulo].filter(Boolean).join(' · ') : '')
