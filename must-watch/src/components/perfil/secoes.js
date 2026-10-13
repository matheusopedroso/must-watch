/*
 * As seções do Perfil e a ORDEM das linhas, num lugar só: a tela (/ajustes) e o menu do topo
 * no PC leem daqui (itensDoPerfil). Testes em tests/perfil-secoes.test.mjs.
 * Sem isto, dois lugares listariam as mesmas coisas e sairiam do ar um do outro no primeiro
 * item novo.
 *
 * O `id` é o que vai para a URL (?aba=conta). Os endereços antigos continuam valendo —
 * /ajustes?aba=avisos é o link que as notificações já enviadas abrem, e ?abrir=streamings é
 * o atalho do chip de streamings.
 */
export const SECOES = [
  {
    id: 'conta',
    titulo: 'Conta',
    descricao: 'Entrar, sair e sincronizar entre aparelhos',
    subtitulo: 'login e sincronização',
    icone: 'conta',
  },
  {
    id: 'conteudo',
    titulo: 'Conteúdo',
    descricao: 'Streamings, seções da Início e mais',
    subtitulo: 'o que aparece para você',
    icone: 'conteudo',
  },
  {
    id: 'aparencia',
    titulo: 'Aparência',
    descricao: 'Cor, formato dos cartões, tela de abertura e abas',
    subtitulo: 'o jeito do app',
    icone: 'aparencia',
  },
  {
    id: 'avisos',
    titulo: 'Avisos',
    descricao: 'Episódio novo, estreias e avisos no celular',
    subtitulo: 'episódios novos, estreias e vozes',
    icone: 'avisos',
  },
  {
    id: 'app',
    titulo: 'App',
    descricao: 'Instalar na tela inicial, versão e créditos',
    subtitulo: 'instalação e créditos',
    icone: 'app',
  },
  {
    id: 'admin',
    titulo: 'Administração',
    descricao: 'Dublagens, convites e ferramentas internas',
    subtitulo: 'ferramentas de administração',
    icone: 'admin',
    soAdmin: true,
  },
]

export const IDS_VALIDOS = SECOES.map((s) => s.id)

/* as linhas do Perfil que levam a OUTRA tela (não a uma seção de /ajustes) */
const ATALHOS = {
  plano: {
    id: 'plano', titulo: 'Seu plano', descricao: 'O que está liberado para você e o que vem nos outros planos',
    icone: 'plano', para: { name: 'planos' },
  },
  vozes: {
    id: 'vozes', titulo: 'Vozes que você segue', descricao: 'Os dubladores que você segue: título novo com a voz deles vira aviso',
    icone: 'vozes', para: { name: 'vozes' },
  },
  retrospectiva: {
    id: 'retrospectiva', titulo: 'Sua retrospectiva', descricao: 'O que você assistiu no mês e no ano, e a voz que mais te acompanhou',
    icone: 'retrospectiva', para: { name: 'retrospectiva' },
  },
  sobre: {
    id: 'sobre', titulo: 'Sobre o Must Watch', descricao: 'Versão, créditos e de onde vêm os dados',
    icone: 'sobre', para: { name: 'sobre' },
  },
}

/*
 * A ORDEM das linhas do Perfil (e do menu do topo no PC): seções e atalhos misturados.
 * "Sair da conta" fica sempre por último, fora daqui (é uma ação, não um lugar).
 */
export const ORDEM_PERFIL = ['conta', 'plano', 'admin', 'vozes', 'conteudo', 'aparencia', 'retrospectiva', 'avisos', 'app', 'sobre']

/* as linhas que esta pessoa vê, na ordem: { id, titulo, descricao, icone, para } */
export function itensDoPerfil(ehAdmin) {
  return ORDEM_PERFIL
    .map((id) => {
      if (ATALHOS[id]) return ATALHOS[id]
      const secao = secaoPorId(id)
      return secao && { ...secao, para: { name: 'ajustes', query: { aba: id } } }
    })
    .filter((item) => item && (!item.soAdmin || ehAdmin))
}

export const secaoPorId = (id) => SECOES.find((s) => s.id === id) || null
