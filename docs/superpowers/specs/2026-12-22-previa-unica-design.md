# Prévia única das fontes, com "só o que muda" — design (Fase 2, parte 1)

## Por quê
O "Importar dublagem" lê uma fonte por vez. Completar uma obra com a wiki E o DubLanet são duas importações, e quando
as duas discordam a segunda vira "Completa o atual" sem mostrar a diferença. O usuário quer o fluxo "robusto, completo
e com boa usabilidade": ver de uma vez o que cada fonte traz e só o que muda em relação ao cadastrado.

## Metas
- Ao abrir o modal (sem página ou tópico pedidos), procurar **juntas** a página da wiki e o tópico do DubLanet, com
  as mesmas regras da importação automática; achou alguma → a prévia já abre com as que achou.
- Uma prévia com as linhas de **todas as fontes lidas**, agrupadas pelo ator (ou personagem), cada voz com o selo da
  fonte; as fontes concordando = uma linha só com os dois selos.
- **Fontes divergindo** no mesmo ator: as duas linhas, com aviso. Vem marcada a que já está cadastrada (nada a fazer);
  sem nenhuma cadastrada, a da wiki; a outra desmarcada. (Decisão do usuário, 22/12.)
- **"Só o que muda"**: a lista em seções — Muda (entra / outra voz / completa), Sem ator, e "Sem mudança (N)" recolhida.
- **"+ Fonte"** na prévia: volta à escolha das fontes e o que for lido SOMA à prévia (o AniList entra por aí ou pelo
  botão "+ AniList" no anime; ele é lento, nunca é lido sozinho ao abrir).
- A gravação continua uma só (com o Desfazer); cada voz leva a origem da sua fonte (o crédito por fonte de hoje).

## Não-metas
O ano da dublagem na prévia e a migração (parte 2); completar as obras do lote com as outras fontes (parte 3).

## Restrições
- Nenhuma leitura a mais no Firestore. Ao abrir: as leituras da wiki (até 4 páginas, como a automática) e uma ida ao
  DubLanet pelo servidor (o índice e a ficha, como hoje).
- O editor (não admin) continua como hoje: a busca automática ao abrir é só do admin (o editor grava só atores do
  elenco do TMDB e não tem as escolhas lembradas, pendências nem vozes adicionais).
- Aberto com `pagina` (reimportar) ou `dublanet` (tópico): só aquela fonte, como hoje (dá para "+ Fonte" depois).
- Licenças como hoje: o crédito da obra fica com a wiki quando alguma linha dela entra (CC BY-SA); o AniList não troca
  o crédito que a obra já tem.

## Abordagens consideradas
1. **Juntar as fontes por ator na prévia, gravando cada fonte com a sua ficha (escolhida).** Cada fonte é montada
   pelo motor como hoje (`montarLinhas`); a prévia guarda as fontes lidas e mostra os grupos; a gravação faz
   `entradasDaImportacao` por fonte, em sequência (a ficha de cada uma soma à anterior: `juntarFichas`), e um
   `definirLote` só. Não muda o motor nem a gravação: o mesmo ator vindo de duas fontes já se junta
   (`juntarEntradasDoMesmoAtor`).
2. Juntar os TEXTOS das fontes antes de montar. Descartada: as fichas têm versões e estúdios diferentes e a origem de
   cada voz (o crédito) se perderia.
3. Um motor novo de "linha unificada". Descartada: duplicaria a regra que a prévia, os lotes e o servidor dividem.

## Como (decidido)
- **Achar ao abrir:** `encontrarPaginaAutomatica` e `encontrarTopicoAutomatico` (services/importarDublagem.js), em
  paralelo, com as opções da prévia (escolhas lembradas do admin, "só o personagem"); o DubLanet sem a busca de quem
  está fora do elenco (seriam vários tópicos lidos). Enquanto procura, a escolha das fontes aparece com "Procurando a
  página da wiki e o tópico do DubLanet…"; se o admin escolher algo antes, a procura é descartada.
- **Dados da prévia:** `fontes: [{ id: 'wiki'|'dublanet'|'anilist'|'ficha', fonte, origem, texto, resultado }]`; as linhas
  de todas, cada uma com `fonteId` e id único (`wiki:3`). As vozes adicionais de todas juntas (sem repetir a pessoa);
  os estúdios e o "Por identificar" somados; estúdio padrão: o da wiki se ela tem um só, senão o do DubLanet.
- **Grupos (regra pura, `utils/previaUnica.js`, com testes):** a chave é o ator (`a:<id>`) ou, sem ator, a linha
  (`p:<idDaPendencia>`). Concorda = as mesmas pessoas nas linhas (`mesmoDublador`). Ação do grupo pela linha principal:
  `entra` (novo), `outra-voz` (soma com novos e já tinha voz), `completa` (soma sem novos), `igual`, `sem-ator`.
  As fontes são comparadas pela união das pessoas de cada uma (o mesmo ator com dois papéis numa fonte); a fonte
  escolhida do grupo é a primeira, pela prioridade (wiki > dublanet > anilist > ficha), que muda algo.
  Marcação padrão: **a voz cadastrada vence** — a linha cuja voz não é nenhuma das cadastradas vem desmarcada com
  "Diferente do cadastrado", com uma fonte ou várias (numa redublagem, marque você); concorda → as linhas da fonte
  escolhida; diverge → nenhuma se alguma fonte traz a voz cadastrada, senão as da fonte escolhida.
  (Revisão de 22/12: o "uma só → como hoje" desta seção contradizia a regra aprovada; corrigido.)
- **Tela:** a barra das fontes no topo (o nome e o link de cada uma, "+ Fonte", "+ AniList" no anime); as seções;
  em cada linha o selo das fontes e, na divergência, "As fontes divergem". O resto da linha como hoje.
- **Estúdio padrão por fonte:** o campo vale para a fonte de onde veio o estúdio dele; as outras ficam com o único
  estúdio delas, ou nenhum (a versão da ficha diz). As vozes adicionais levam a fonte e gravam com a ficha dela.
- **"+ Fonte" e ✕** não desfazem o que o admin fez nas fontes que ficam (ator escolhido, marcações, "É pessoa").
- **Gravar:** por fonte, na ordem da prioridade: `entradasDaImportacao(linhasDaFonte, padrão, fichaDaFonte, fichaAteAqui)`;
  as vozes adicionais vão na primeira chamada; o "Só LOCAL" que sai, as pendências (sem repetir a mesma linha) e as
  escolhas lembradas como hoje.

## Para quem constrói
Os nomes dos componentes e a forma da barra de fontes; as mensagens. Testes da regra dos grupos e da gravação por
fonte; os prints (`telas/`) com uma prévia de duas fontes (uma concordando, uma divergindo).
