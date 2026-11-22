/*
 * Repositório — as imagens enviadas: fotos de pessoas, logos de estúdios, imagens de personagem (e as copiadas da wiki).
 * O app importa daqui (nomes sem banco). Hoje a implementação é o Firestore
 * (services/firebase/imagens.js); trocar o banco é trocar a origem abaixo. Ver src/repositorios/README.md.
 */
export {
  enviarFotoPessoaFirebase as enviarFotoPessoa,
  enviarLogoEstudioFirebase as enviarLogoEstudio,
  enviarImagemPersonagemFirebase as enviarImagemPersonagem,
  copiarFotoDaWikiFirebase as copiarFotoDaWiki,
  copiarLogoDaWikiFirebase as copiarLogoDaWiki,
} from '@/services/firebase/imagens.js'
