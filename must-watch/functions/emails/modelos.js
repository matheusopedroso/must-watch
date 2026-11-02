/*
 * Os e-mails do Must Watch: cada modelo devolve { assunto, preheader, html, texto }. Quem manda é
 * functions/listaEspera.js (filaDeEmail → a coleção `mail`, que a extensão Trigger Email do Firebase
 * envia): o "aprovado" ao aprovar, o "pedido recebido" quando o pedido chega. O "convite" fica pronto
 * para quando o Convidar (pedidos antigos, sem conta) também for por e-mail.
 *
 *   pedidoRecebido({ nome, email })                 entrou na lista de espera
 *   aprovado({ nome, email })                       o admin aprovou: é só entrar com o Google
 *   convite({ nome, codigo, link, validadeDias })    convite com código (os pedidos antigos, sem conta)
 *
 * HTML de e-mail é outro mundo: tabelas, estilo em cada tag e nada de CSS externo, fonte da web ou
 * SVG (o Gmail e o Outlook ignoram). As cores são as do app (src/assets/base/_variaveis.scss), escritas
 * aqui porque o e-mail não lê variável. Sempre vai junto a versão em texto puro: ajuda a não cair no
 * spam e é o que aparece em quem bloqueia HTML. As imagens ficam no próprio site (public/email/).
 * Testes em tests/emails.test.mjs.
 */
const SITE = 'https://mustwatch.com.br'
const CONTATO = 'contato@mustwatch.com.br'

const COR = {
  fundo: '#100f0e', cartao: '#1a1816', borda: '#2a2723', creme: '#f6efdd', suave: '#a39b8e',
  dourado: '#e9b649', sobreDourado: '#231803', verde: '#6fa8a0',
}
const FONTE = "'Helvetica Neue', Helvetica, Arial, sans-serif"

const escapar = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const primeiroNome = (nome) => String(nome || '').trim().split(/\s+/)[0] || ''
const oi = (nome) => (primeiroNome(nome) ? `Oi, ${primeiroNome(nome)}!` : 'Oi!')

/* ── peças ─────────────────────────────────────────────────────────────── */

const paragrafo = (html, { cor = COR.creme, tamanho = 16, margem = 16 } = {}) =>
  `<p style="margin:0 0 ${margem}px;color:${cor};font-family:${FONTE};font-size:${tamanho}px;line-height:1.6;">${html}</p>`

/* botão "à prova de Outlook": a tabela pinta o fundo, o link ocupa tudo */
const botao = (texto, link) => `
<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:8px 0 24px;">
  <tr><td style="border-radius:999px;background:${COR.dourado};">
    <a href="${escapar(link)}" target="_blank" style="display:inline-block;padding:16px 32px;border-radius:999px;color:${COR.sobreDourado};font-family:${FONTE};font-size:16px;font-weight:700;text-decoration:none;">${escapar(texto)}</a>
  </td></tr>
</table>`

/* lista numerada com o número numa bolinha */
const passos = (itens) => `
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 24px;">
  ${itens.map(([titulo, texto], i) => `
  <tr>
    <td width="40" valign="top" style="padding:0 0 16px;">
      <div style="width:28px;height:28px;border-radius:14px;background:${COR.borda};color:${COR.dourado};font-family:${FONTE};font-size:14px;font-weight:700;line-height:28px;text-align:center;">${i + 1}</div>
    </td>
    <td valign="top" style="padding:2px 0 16px;font-family:${FONTE};">
      <div style="color:${COR.creme};font-size:15px;font-weight:700;line-height:1.4;">${escapar(titulo)}</div>
      <div style="color:${COR.suave};font-size:14px;line-height:1.5;">${escapar(texto)}</div>
    </td>
  </tr>`).join('')}
</table>`

const logoDoTopo = `<tr><td align="center" style="padding:0 0 24px;">
        <a href="${SITE}" target="_blank"><img src="${SITE}/email/logo-branca.png" width="140" alt="Must Watch" style="display:block;width:140px;height:auto;border:0;"></a>
      </td></tr>`

/* a moldura de todo e-mail: preheader escondido, logo (com capa, vale o logo da capa), o cartão e o rodapé */
function moldura({ titulo, preheader, capa = null, conteudo, motivo }) {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark light">
<meta name="supported-color-schemes" content="dark light">
<title>${escapar(titulo)}</title>
</head>
<body style="margin:0;padding:0;background:${COR.fundo};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${COR.fundo};">${escapar(preheader)}&#8204;&nbsp;&#8204;&nbsp;&#8204;&nbsp;&#8204;&nbsp;&#8204;&nbsp;&#8204;&nbsp;&#8204;&nbsp;&#8204;&nbsp;</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:${COR.fundo};">
  <tr><td align="center" style="padding:32px 16px;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;">
      ${capa ? '' : logoDoTopo}
      <tr><td style="background:${COR.cartao};border:1px solid ${COR.borda};border-radius:16px;overflow:hidden;">
        ${capa ? `<a href="${escapar(capa.link)}" target="_blank"><img src="${capa.src}" width="560" alt="${escapar(capa.alt)}" style="display:block;width:100%;height:auto;border:0;border-radius:16px 16px 0 0;"></a>` : ''}
        <div style="padding:32px 32px 8px;">${conteudo}</div>
      </td></tr>
      <tr><td style="padding:24px 16px 0;text-align:center;font-family:${FONTE};font-size:12px;line-height:1.6;color:${COR.suave};">
        ${escapar(motivo)}<br>
        Dúvidas? Responda este e-mail ou escreva para <a href="mailto:${CONTATO}" style="color:${COR.suave};">${CONTATO}</a>.<br>
        <a href="${SITE}" style="color:${COR.suave};">mustwatch.com.br</a> · Filmes e séries com a dublagem brasileira no centro.
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`
}

const titulo = (texto) =>
  `<h1 style="margin:0 0 16px;color:${COR.creme};font-family:${FONTE};font-size:26px;line-height:1.25;font-weight:800;">${texto}</h1>`
const selo = (texto, cor = COR.dourado) =>
  `<div style="display:inline-block;margin:0 0 16px;padding:4px 12px;border:1px solid ${cor};border-radius:999px;color:${cor};font-family:${FONTE};font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;">${escapar(texto)}</div>`

const MOTIVO_LISTA = 'Você recebeu este e-mail porque pediu para entrar no beta do Must Watch. Não foi você? Pode ignorar.'
const ASSINATURA = 'Bom filme!<br>Matheus, do Must Watch'

/* ── os modelos ────────────────────────────────────────────────────────── */

function pedidoRecebido({ nome = '', email = '' } = {}) {
  const assunto = 'Você está na lista do Must Watch 🎬'
  const preheader = 'Recebemos seu pedido. Quando chegar a sua vez, avisamos por aqui.'
  const conteudo = [
    selo('Lista de espera'),
    titulo('Você está na lista ✓'),
    paragrafo(`${escapar(oi(nome))} Recebemos seu pedido para entrar no beta do Must Watch.`),
    paragrafo('O app está em testes com um grupo pequeno, e os pedidos são aprovados por ordem de chegada. Quando chegar a sua vez, você recebe outro e-mail — e aí é só abrir o app com a sua conta Google' +
      (email ? ` (<strong style="color:${COR.creme};">${escapar(email)}</strong>)` : '') + '. Sem código, sem senha.'),
    paragrafo('Enquanto isso, dá uma olhada no que vem por aí:', { margem: 16 }),
    passos([
      ['Quem dubla quem', 'As vozes brasileiras de cada personagem, em filmes e séries.'],
      ['Onde assistir dublado', 'Em qual streaming o título está, e se tem a versão dublada.'],
      ['Seu histórico e suas listas', 'O que você viu, o que quer ver e as notas que você deu.'],
    ]),
    botao('Conhecer o projeto', `${SITE}/sobre`),
    paragrafo(ASSINATURA, { cor: COR.suave, tamanho: 14 }),
  ].join('\n')
  const texto = [
    `${oi(nome)} Recebemos seu pedido para entrar no beta do Must Watch.`,
    '',
    'O app está em testes com um grupo pequeno, e os pedidos são aprovados por ordem de chegada.',
    `Quando chegar a sua vez, você recebe outro e-mail — e aí é só abrir o app com a sua conta Google${email ? ` (${email})` : ''}. Sem código, sem senha.`,
    '',
    `Conheça o projeto: ${SITE}/sobre`,
    '',
    'Bom filme!',
    'Matheus, do Must Watch',
    '',
    MOTIVO_LISTA,
  ].join('\n')
  return { assunto, preheader, texto, html: moldura({ titulo: assunto, preheader, conteudo, motivo: MOTIVO_LISTA }) }
}

function aprovado({ nome = '', email = '', link = `${SITE}/entrar` } = {}) {
  const assunto = 'Você entrou no beta do Must Watch 🎉'
  const preheader = 'Seu acesso está liberado. É só entrar com a sua conta Google.'
  const conteudo = [
    selo('Acesso liberado', COR.verde),
    titulo('Chegou a sua vez!'),
    paragrafo(`${escapar(oi(nome))} Seu acesso ao beta do Must Watch está liberado.`),
    paragrafo('É só abrir o app e entrar com a mesma conta Google do pedido' +
      (email ? ` (<strong style="color:${COR.creme};">${escapar(email)}</strong>)` : '') + ' — sem código.'),
    botao('Abrir o Must Watch', link),
    paragrafo(`<strong style="color:${COR.creme};">Para começar bem</strong>`, { margem: 16 }),
    passos([
      ['Marque o que você já viu', 'Suas notas deixam as sugestões da Início com a sua cara.'],
      ['Escolha seus streamings', 'Assim o app mostra primeiro o que dá para ver agora.'],
      ['Descubra as vozes', 'Toque no elenco de um título e veja quem dubla cada personagem.'],
    ]),
    paragrafo(`No celular, instale o app: abra o site no navegador e toque em <strong style="color:${COR.creme};">Adicionar à tela inicial</strong>. Ele abre em tela cheia e avisa quando sai episódio novo.`, { cor: COR.suave, tamanho: 14 }),
    paragrafo(`É um beta: se algo parecer estranho, use <strong style="color:${COR.creme};">Reportar um problema</strong> no menu do perfil. Cada relato ajuda muito.`, { cor: COR.suave, tamanho: 14 }),
    paragrafo(ASSINATURA, { cor: COR.suave, tamanho: 14 }),
  ].join('\n')
  const texto = [
    `${oi(nome)} Seu acesso ao beta do Must Watch está liberado.`,
    '',
    `É só abrir o app e entrar com a mesma conta Google do pedido${email ? ` (${email})` : ''} — sem código:`,
    link,
    '',
    'Para começar bem:',
    '1. Marque o que você já viu: suas notas deixam as sugestões da Início com a sua cara.',
    '2. Escolha seus streamings: assim o app mostra primeiro o que dá para ver agora.',
    '3. Descubra as vozes: toque no elenco de um título e veja quem dubla cada personagem.',
    '',
    'No celular, instale o app: abra o site no navegador e toque em "Adicionar à tela inicial".',
    'É um beta: se algo parecer estranho, use "Reportar um problema" no menu do perfil.',
    '',
    'Bom filme!',
    'Matheus, do Must Watch',
    '',
    MOTIVO_LISTA,
  ].join('\n')
  const capa = { src: `${SITE}/og-image.jpg`, link, alt: 'Must Watch: filmes e séries com a dublagem brasileira no centro' }
  return { assunto, preheader, texto, html: moldura({ titulo: assunto, preheader, capa, conteudo, motivo: MOTIVO_LISTA }) }
}

function convite({ nome = '', codigo, link, validadeDias = 30 } = {}) {
  const assunto = 'Seu convite para o Must Watch 🎟️'
  const preheader = `Seu código de acesso ao beta: ${codigo}`
  const motivo = 'Você recebeu este convite de alguém do Must Watch. Não esperava? Pode ignorar.'
  const conteudo = [
    selo('Convite'),
    titulo('Seu convite chegou'),
    paragrafo(`${escapar(oi(nome))} Você foi convidado para o beta do Must Watch, o app de filmes e séries com a dublagem brasileira no centro.`),
    `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:8px 0 16px;">
      <tr><td align="center" style="padding:24px 16px;border:1px dashed ${COR.dourado};border-radius:16px;background:${COR.fundo};">
        <div style="color:${COR.suave};font-family:${FONTE};font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;">Seu código</div>
        <div style="margin-top:8px;color:${COR.dourado};font-family:'Courier New',Courier,monospace;font-size:28px;font-weight:700;letter-spacing:0.12em;">${escapar(codigo)}</div>
      </td></tr>
    </table>`,
    botao('Usar meu convite', link),
    paragrafo(`O link já preenche o código: é só entrar. Ele vale por ${validadeDias} dias e é para uma pessoa.`, { cor: COR.suave, tamanho: 14 }),
    paragrafo(ASSINATURA, { cor: COR.suave, tamanho: 14 }),
  ].join('\n')
  const texto = [
    `${oi(nome)} Você foi convidado para o beta do Must Watch, o app de filmes e séries com a dublagem brasileira no centro.`,
    '',
    `Seu código: ${codigo}`,
    `Use por este link (ele já preenche o código): ${link}`,
    '',
    `O convite vale por ${validadeDias} dias e é para uma pessoa.`,
    '',
    'Bom filme!',
    'Matheus, do Must Watch',
    '',
    motivo,
  ].join('\n')
  return { assunto, preheader, texto, html: moldura({ titulo: assunto, preheader, conteudo, motivo }) }
}

module.exports = { pedidoRecebido, aprovado, convite, escapar, CONTATO }
