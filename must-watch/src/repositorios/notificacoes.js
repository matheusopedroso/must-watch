/*
 * Repositório — os avisos no celular (push): ligar, desligar, testar e o registro do aparelho.
 * O app importa daqui (nomes sem banco). Hoje a implementação é o Firestore
 * (services/firebase/notificacoes.js); trocar o banco é trocar a origem abaixo. Ver src/repositorios/README.md.
 */
export {
  motivoIndisponivel,
  suportaAvisosPush,
  permissaoAvisos,
  tokenDesteAparelho,
  ligarAvisosPush,
  testarAvisoLocal,
  ultimoPushRecebido,
  finalDoToken,
  renovarRegistroPush,
  desligarAvisosPush,
  salvarInscricaoPush,
  salvarSaindoPush,
  avisarQuandoAbrirEspecial,
} from '@/services/firebase/notificacoes.js'
