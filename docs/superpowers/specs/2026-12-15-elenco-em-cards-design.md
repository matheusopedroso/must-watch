# Aba Elenco em cards (com página do elenco completo)

Data: 15/12/2026 · Aprovado pelo dono na conversa.

## Por quê
O dono quer o elenco mais visual: cards grandes com a foto do ator, como nos apps de streaming. Hoje a aba Elenco é
uma lista de cartões em linha (foto pequena). É um TESTE só na aba Elenco: a aba Detalhes não muda (o "Dubladores
desta obra" continua lá, como está).

## Objetivos
- Aba Elenco: um carrossel com os 20 primeiros do elenco em cards retrato.
- Uma página "Elenco completo" com tudo o que a aba tem hoje.
- O nome do dublador no card é claramente clicável (pedido do dono: "um bom feedback para a pessoa enxergar
  facilmente").

## Não-objetivos
- Mexer na aba Detalhes, no "Dubladores desta obra" ou na página de episódio.
- Abrir o título num modal: o título continua sendo uma página (link, voltar do celular, prévia do link).
- Leituras novas no banco: tudo sai do elenco e da dublagem que a página já carregou.

## Abordagens consideradas
1. Carrossel de elenco também na aba Detalhes, ao lado do "Dubladores desta obra": descartada (repetiria as mesmas
   pessoas nas obras dubladas; o dono preferiu manter os dubladores no Detalhes).
2. Juntar elenco e dubladores num carrossel só no Detalhes: descartada (a foto grande hoje é a do dublador).
3. **Escolhida: só a aba Elenco muda.** Carrossel de 20 + página do elenco completo, que é a aba de hoje.

## O desenho
**Aba Elenco**
- Cabeçalho "Elenco · N pessoas" com "Ver elenco completo" e as setas do carrossel (TrilhoComSetas).
- Card no MESMO formato dos retratos da página do dublador (pessoa/RetratoVoz.vue: foto 3:4 com cantos do app,
  nome e linha de baixo), indicado pelo dono como o exemplo: a foto do ator (FotoPessoa com pessoa-id), o nome, o
  personagem (com o nome da dublagem brasileira, como a aba faz hoje) e, se tiver, o dublador:
  - a "fotinha redonda" do dublador no canto de baixo da foto do ator, como os rostos dos personagens no canto do
    pôster em "Títulos dublados" na página do dublador (PilhaPersonagens.vue): até 3 encavaladas quando há mais de
    um dublador (versões), com a borda do fundo;
  - a linha "Voz: Nome ›" (ou "2 vozes ›") embaixo do personagem, na cor de destaque e sublinhada;
  - a fotinha e a linha são UM botão (fora do botão do ator): no hover/foco, a fotinha cresce um pouco e ganha a
    borda de destaque e a linha muda de cor; no toque, o estado pressionado. Abre o mesmo modal de vozes de hoje
    ('ver-dubladores').
  - série: "N episódios" no card.
  - admin/editor: um microfone discreto no canto da foto (editar ou sugerir, como hoje).
- Tocar na foto ou no nome abre o ator (como hoje).
- Os 20: os principais do elenco, completando com os demais que têm voz (a mesma ordem da aba de hoje).
- No fim do carrossel, um card "Ver elenco completo →".
- Embaixo: "Por dublador" (com 2+ dubladores) e "Vozes adicionais" (se houver), como seções, iguais às de hoje.
- Sem elenco: o mesmo "Elenco não disponível."

**Página "Elenco completo"** (`/titulo/:tipo/:id/elenco`, nome `elenco`)
- A aba Elenco de hoje inteira (AbaElenco): busca, Principais/Demais, Por dublador, Vozes adicionais, filtro de
  estúdio, ações do admin e do editor, fonte da dublagem.
- Com o título e um "voltar para o título" no topo; os mesmos modais da página do título.

## Restrições
- Classes utilitárias do projeto; espaçamentos em múltiplos de 8px; textos ≥ 12px (teste padroes-visuais).
- FotoPessoa sempre com pessoa-id (tests/fotos-de-pessoa).

## Para quem constrói (chamadas minhas)
- A página reaproveita a DetalhesView num modo "só elenco" (mesma carga do título, mesmos modais), em vez de uma view
  nova que repetiria a carga.
- A lógica do elenco que a aba e a página dividem (principais, demais com voz, dubladores, por dublador) sai da
  AbaElenco para um composable.
