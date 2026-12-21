// "Limpar sem obras" (telas/main.js): cadastros com 0 títulos no índice da Busca e o que cada um tem de verdade
const d = (id, nome) => ({ id, nome, obras: 0, foto: null, titulos: [], estudios: [] })
export const DUBLADORES_SEM_OBRAS = [
  d('mw-mauro-araujo', 'Mauro Araujo'), d('mw-sobra-silva', 'Sobra Silva'), d('501', 'Só Vozes Adicionais'),
  d('mw-diretora-fulana', 'Diretora Fulana'), d('502', 'Ganhou Obra Hoje'), d('mw-leitura-falha', 'Leitura Que Falha'),
  { id: '9', nome: 'Com Obras', obras: 40, foto: null, titulos: [], estudios: [] },
]
