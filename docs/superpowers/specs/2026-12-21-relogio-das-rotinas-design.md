# Relógio das rotinas — 14 agendamentos → 2 (design)

**Data:** 21/12/2026 · **Auditoria:** projeto "Must Watch" → `claude/auditoria-geral-2026-12.md` (P1, item 1)

## Por quê
O Cloud Scheduler cobra US$ 0,10 por tarefa por mês, com 3 grátis por conta de cobrança. As 14 funções agendadas
(`onSchedule`) custam ~US$ 1,10/mês (~R$ 6, ~15% do teto de R$ 40). Com 2 tarefas, o custo vai a zero e sobra 1
tarefa grátis para outro projeto na mesma conta.

## Abordagens
1. Relógio que publica em tópicos do Pub/Sub, um gatilho por rotina — **descartada**: a conta do CI não cria tópicos
   (403 em `pubsub.topics.create`, já registrado em `functions/freioDeCusto.js`).
2. Relógio que chama funções HTTP privadas ou filas do Cloud Tasks — permissões incertas no CI, e o relógio teria que
   esperar ou abandonar as chamadas. **Descartada.**
3. **Escolhida:** o relógio roda as rotinas devidas **dentro dele mesmo**, em paralelo. As rotinas pesadas de domingo
   (2 GiB) ficam numa segunda tarefa, em sequência.

## Como funciona
- Cada módulo troca `exports.X = onSchedule(opcoes, fn)` por `agendar('X', opcoes, fn)` (mesmas opções, mesmo
  corpo). `functions/agenda.js` guarda a lista e decide quem roda.
- `relogio` (`*/15 * * * *`, America/Sao_Paulo, 1 GiB, 1800 s): roda **em paralelo** as rotinas leves cujo horário
  cai no quarto de hora atual (`[hh:mm, hh:mm+15)`), cada uma isolada (o erro de uma não para as outras), com o
  tempo de cada uma no registro. Horário fora da grade de 15 min roda no começo do quarto de hora (vigia `:17` → `:15`,
  saindo do streaming `06:10` → `06:00`, chegou `06:20` → `06:15`).
- `rotinaDeDomingo` (`every sunday 03:30`, 2 GiB, 1800 s): as rotinas de 2 GiB **em sequência**, na ordem do horário
  (cópia de segurança 03:30, depois a reconstrução dos estúdios 04:00). Todas as pesadas têm que ser de domingo
  (há teste).
- Segredos: a união dos de cada grupo.
- Deploy: antes de subir as funções, o CI apaga as 14 antigas que ainda existirem (`functions:delete … --force`,
  só as da lista). Depois disso o passo não faz nada. O atalho do token novo passa a subir `functions:relogio`.

## Não-metas
Mudar o que cada rotina faz, o horário de cada uma (além do arredondamento acima) ou o lote do DubLanet (GitHub Actions).

## Riscos
- Um quarto de hora com várias rotinas: em paralelo, o mais longo manda (vigia: até 900 s < 1800 s).
- Memória compartilhada no relógio: 1 GiB (antes, no máximo 512 MiB por rotina).
- Um disparo perdido do relógio pula as rotinas daquele quarto de hora, como pularia hoje.

## Adendo (revisão, 21/12)
- **Memória:** as rotinas de 512 MiB (episódios, Pluto, bolão, vigia) tinham instância própria. No relógio (1 GiB)
  elas vão **em fila**, uma por vez, e as outras em paralelo com a fila. Pior quarto de hora: 09:00, episódios 540 s +
  Pluto 300 s + bolão 300 s = 1.140 s, abaixo de 1.800 s. Há teste que fixa essa regra.
- **Deploy sem buraco:** só quando as funções mudaram. Se alguma antiga existe:
  1. sobem `relogio` e `rotinaDeDomingo` (`--only`);
  2. as antigas saem (`functions:delete`, só as da lista);
  3. roda o deploy completo.
  Lista ilegível ou com menos de 10 funções: o CI para antes de mudar qualquer coisa. O atalho só do token (`TOKEN_NOVO`)
  nunca apaga nada.
- **Minutos fora da grade:** o vigia decide o que disparar só pela hora (`disparoGithub.js`), então `:17` → `:15` não
  muda nada; "saindo" (06:00) continua antes de "chegou" (06:15).
