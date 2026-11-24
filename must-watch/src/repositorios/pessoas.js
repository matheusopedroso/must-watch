/*
 * Repositório — pessoas e dubladores: o cadastro local, os desativados, os apelidos da wiki, a busca e as listas do admin.
 * O app importa daqui (nomes sem banco). Hoje a implementação é o Firestore
 * (services/firebase/pessoas.js); trocar o banco é trocar a origem abaixo. Ver src/repositorios/README.md.
 */
export {
  gerarIndicePessoasLocaisFirebase as gerarIndicePessoasLocais,
  buscarPessoasLocaisFirebase as buscarPessoasLocais,
  listarDubladoresIncompletosFirebase as listarDubladoresIncompletos,
  listarDubladoresFirebase as listarDubladores,
  carregarPessoaFirebase as carregarPessoa,
  carregarPessoasFirebase as carregarPessoas,
  carregarPessoasComFotoDaWikiFirebase as carregarPessoasComFotoDaWiki,
  salvarPessoaFirebase as salvarPessoa,
  salvarAmostrasVozFirebase as salvarAmostrasVoz,
  carregarPessoasDesativadasFirebase as carregarPessoasDesativadas,
  definirPessoaDesativadaFirebase as definirPessoaDesativada,
  listarDubladoresParaDescricaoFirebase as listarDubladoresParaDescricao,
  carregarObrasParaDescricaoFirebase as carregarObrasParaDescricao,
  salvarBiografiasEmLoteFirebase as salvarBiografiasEmLote,
  gerarIndiceBuscaDubladoresFirebase as gerarIndiceBuscaDubladores,
  carregarIndiceBuscaDubladoresFirebase as carregarIndiceBuscaDubladores,
  carregarApelidosDublagemFirebase as carregarApelidosDublagem,
  salvarApelidoDublagemFirebase as salvarApelidoDublagem,
  removerApelidoDublagemFirebase as removerApelidoDublagem,
  carregarNaoMesmaPessoaFirebase as carregarNaoMesmaPessoa,
  marcarNaoMesmaPessoaFirebase as marcarNaoMesmaPessoa,
} from '@/services/firebase/pessoas.js'
