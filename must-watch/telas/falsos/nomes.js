// "Consertar nomes" (telas/main.js): dubladores do índice da Busca, alguns de nome errado
const d = (id, nome, obras) => ({ id, nome, obras, foto: null, titulos: [], estudios: [] })
export const DUBLADORES_COM_NOME_ERRADO = [
  d('mw-1-2', '1ª-2ª', 3), d('mw-categoria-filmes', 'Categoria:Filmes', 1), d('mw-2015-presente', '2015-presente', 2),
  d('mw-leandro-vila', 'Leandro Vila,', 2), d('777', 'Leandro Vila', 40),
  d('mw-dado-monteiro-1-voz', 'Dado Monteiro (1ª voz', 0), d('888', 'Dado Monteiro', 90),
  d('mw-henrique-carlassara', 'Henrique Carlassara.', 0), d('mw-jaime-queiroz', 'Jaime Queiroz?', 7),
  d('mw-arthur-hector', 'Arthur Salerno/Hector Gomes', 1), d('mw-mpb-4', 'MPB-4', 1),
  d('1', 'Bianca Alencar', 10), d('4242', 'Hector Gomes', 12), d('mw-adna-vanessa', 'Adna CruzVanessa Alves', 1),
]
