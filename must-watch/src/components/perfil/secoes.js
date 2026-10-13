/*
 * As seções do Perfil, num lugar só: a tela (/ajustes) e o menu do topo no PC leem daqui.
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
    descricao: 'Episódio novo, estreias, vozes que você segue e avisos no celular',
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

/* as que esta pessoa pode ver */
export const secoesDe = (ehAdmin) => SECOES.filter((s) => !s.soAdmin || ehAdmin)

export const secaoPorId = (id) => SECOES.find((s) => s.id === id) || null
