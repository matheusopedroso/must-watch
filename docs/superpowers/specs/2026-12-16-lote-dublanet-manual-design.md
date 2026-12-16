# Lote do DubLanet à mão (aba no painel)

Data: 16/12/2026 · Aprovado pelo dono na conversa ("Sim, é a sugestão 2", "Pode fazer a função e manter a importação como está").

## Por quê
O lote do DubLanet só roda sozinho (de hora em hora). O dono quer também importar à mão, acompanhando obra por obra,
como fez com as categorias do lote da wiki (já todas concluídas).

## Objetivos
- Aba "Lote do DubLanet" em Admin → Importação em lote: quantas faltam na fila (filmes, séries, com versões), o filtro
  (Tudo, Filmes, Séries, Versões), quantas por vez (10, 25, 50), Importar / Pausar, e a lista ao vivo de cada obra
  (vozes gravadas, versões, ou o motivo de ter ficado de fora).
- Mesma fila e mesmas travas do automático. O que sai à mão sai da fila; o automático segue de onde parou.

## Não-objetivos
- Mudar o limite do dia (fica 10 mil gravações do lote; o dono decidiu manter).
- Outro motor: o manual usa o mesmo código do automático.

## Abordagens
1. No navegador (como o "Completar com o DubLanet"): descartada — a regra das versões está no servidor; duplicar.
2. **Escolhida: função no servidor, uma obra por chamada** (`importarDoLoteDublanet`): roda o mesmo motor e devolve o
   resultado; a aba chama a próxima enquanto não pausar.
3. Disparar o workflow do GitHub: descartada — só se vê o resultado no fim.

## O desenho
- O processamento de UM item da fila sai de `scripts/rodadaLoteDublanet.cjs` para `functions/loteDublanet.js`
  (`processarItemDaFila`), usado pela rodada e pela função.
- Função `importarDoLoteDublanet` (callable, só admin, `functions/loteManual.js`): `{ tipo, contar? }`.
  - `contar`: devolve os números da fila e do dia, sem importar.
  - Senão: as travas do automático (freio, conta do mês, o lote do dia, o projeto do dia, as leituras), o primeiro item
    da fila do tipo pedido, `processarItemDaFila`, salva a fila e o resumo do card (`admin/lote`, últimas importadas).
  - Devolve o item feito (chave, título, status, vozes, versões, motivo), os números da fila e o que sobra no dia; ou
    `parou` com o motivo (sem orçamento, freio, fila vazia daquele tipo, rodada automática em andamento).
- Trava entre os dois: a função marca `manualAte` (agora + 3 min) na fila; a rodada automática que encontrar
  `manualAte` no futuro não roda ("importação à mão em andamento"). A rodada marca `rodandoAte` ao começar e limpa ao
  terminar; a função recusa enquanto ele estiver no futuro.
- O lote pausado no painel vale só para o automático: o manual é pedido explícito do admin.

## Restrições
- Classes utilitárias; múltiplos de 8px; textos ≥ 12px; CaixaAviso, EstadoVazio, Carregando (CLAUDE.md).
- A função lê a fila (1 doc) e o resumo (1 doc) por obra: o custo extra é ~2 leituras e ~2 gravações por obra.
