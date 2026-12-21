# Importação de dublagem mais robusta — Fase 1 (design)

**Data:** 21/12/2026 · **Pedido:** "ainda tem importações erradas: nomes que não existem, nomes de ações e personagens
(Locução, Placas, Filho do Padeiro, Taxista, Morador 1), estúdio que mudou de nome com o tempo"

## O que os dados mostram (5.749 pessoas e 328 estúdios do índice, 21/12)
- A regra atual (`utils/nomeDePessoa.js`) pega 111 nomes. Escapam títulos de episódio ("O Gênio da Bola",
  "A Namorada do Zezé"), personagens ("Garota Maravilha", "Agumon"), palavras soltas ("Ausente", "Confirmar") e
  "Fulano - Papel". E barra o que não devia: mononônimos reais (Pelé, Fiuk, IZA) e "… Filho" (André Filho, 298 obras).
- **Ter cadastro no TMDB é o sinal mais forte:** 3 casos duvidosos em 2.405 ("Almirante" é um cantor real).
  O lixo está nos só-do-app (`mw-…`), quase todos com 0–1 obra.
- Estúdios: (a) lixo de modelo da wiki no nome ("Delart|direção_de_dublagem=…", "Álamo}}A Cidade…": dezenas);
  (b) grafias ("DuBrasil/Dubrasil", "UniDub/Unidub", "Dublavídeo/Dublavideo", "Iyuno Brasil/Brazil", "Scriptus
  Comunicação/Comunicações"); (c) mudança de nome real ("Wan Macher → Wan Marc"); (d) parecidos que são outra
  empresa ("Audio Corp" ≠ "Audio News").

## Metas
1. **Quem é pessoa, decidido na prévia** (não depois de gravado). Cada nome ganha uma classe:
   - `pessoa` — achou no TMDB, ou já é dublador nosso com 2+ obras;
   - `papel` — o nome é um papel/crédito técnico: começa por palavra de papel e não tem mais nada além de número,
     "do/da …" ou parênteses ("Taxista", "Morador 1", "Filho do Padeiro", "Locução", "Placas", "Letreiros"),
     ou é igual a um personagem da própria obra (elenco do TMDB e da ficha);
   - `lixo` — o que `motivoDoNomeSuspeito` já barra, cara de título ("O/A … …" com 3+ palavras), palavras soltas
     conhecidas ("Ausente", "Confirmar", "Categoria:…");
   - `dividir` — duas pessoas (`partesDoNome`): "A/B", "A e B", "AB" colado;
   - `duvida` — palavra única sem TMDB nem cadastro ("Agumon", "Lacarv"): importa, com selo "confira".
   `papel` e `lixo` vêm **desmarcados** (riscados, com o motivo); um toque devolve. `dividir` mostra "vira A + B".
   A mesma regra entra no **Consertar nomes** (motivo "parece papel ou personagem", só em cadastros do app).
2. **Parecidos antes de criar alguém**: nome sem TMDB que parece um dublador existente ("Mauro Eduardo" ↔
   "Mauro Eduardo Lima", com apelido, sem acento) aparece como "é o Mauro Eduardo Lima (269 obras)?" — usa o índice
   da Busca, sem leitura.
3. **Estúdios**:
   - a leitura corta o lixo de modelo da wiki (`|…`, `}}…`, `?`, "- redublagem…") — na fonte;
   - `utils/estudios.js`: o nome único de cada estúdio e os outros nomes dele (grafias e nomes antigos, com o
     período quando houver: "Wan Macher, até 20xx"). A importação grava o nome único;
   - **"Juntar estúdios"** no admin: os grupos que o app sugere (grafia: já marcados; nome parecido: desmarcados,
     porque pode ser outra empresa) e você confirma; ao confirmar, entra na tabela e as obras são corrigidas em lote
     (com a medição de leituras/gravações antes e o Diagnóstico depois — lição de 23/11).
   - A página do estúdio mostra o nome atual e "antes: …".
4. **Desfazer importação**: antes de gravar, a cópia do documento da obra (`dublagensAnteriores/{obra}`, 1 gravação,
   guardada 30 dias); "Desfazer" no aviso e no Registro de ações.
5. **O modal em etapas** (escolher → ler → prévia → gravar → pronto | erro), num composable testável; falha no meio
   da gravação diz o que já foi e permite tentar de novo.

## Não-metas (Fase 2+)
Prévia única de todas as fontes, "só o que muda", ano da dublagem, conferência contínua.

## Decisões (minhas, para você corrigir)
- Estúdio que mudou de nome: **uma página só**, com o nome atual e os anteriores listados ("antes: Wan Macher").
- Nada é juntado sem você confirmar, exceto o lixo de modelo da wiki (é sempre erro de leitura).
- `duvida` importa (com selo); só `papel` e `lixo` saem por padrão.

## Ordem
1 (classificador + prévia + Consertar nomes) → 3a (estúdio limpo na leitura) → 2 (parecidos) → 4 (desfazer) →
3b/3c (tabela e "Juntar estúdios", com a migração medida) → 5 (etapas, junto do 4).
