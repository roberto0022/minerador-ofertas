// Análise avançada de oferta — Franklim + Scale, por cima do Score v2.
// Fontes: Radar de Ofertas de Franklim (rubrica 0-10, corte >= 6) e
// The Scale Compound partes 1-2 (travas, vereditos Diamante/Ouro/Média/Descarta,
// reposicionamento 60-80% abaixo da origem e funil com ticket 1,5x-2,3x o front).
//
// Regras desta análise:
// - NÃO substitui o Score v2 (src/score.js, 0-100, 6 fatores). Complementa-o.
// - Função pura, sem imports e sem acesso a banco/rede: recebe só os dados já
//   coletados e devolve um objeto serializável. Pode ser usada no servidor
//   (src/score.js -> detalhePagina) e, no futuro, em qualquer outro lugar.
// - `dependeVideo` nunca chega do servidor (detalhePagina não o calcula):
//   fica sempre "não visível" até verificação manual na página/checkout.
//   Não se infere de VSL (vídeo de vendas não é o entregável).
// - `var7` é uma variação ABSOLUTA (nº de anúncios a mais/menos em 7 dias),
//   não uma percentagem: nunca lhe juntar "%" no texto.
// - NUNCA inventa um número. Campo não visível fica com pontos null,
//   justificativa "não visível" e entra na lista `verificar` (revisão manual).
// - Um veredito Diamante/Ouro só é dado com os sinais verificados; sem os
//   dados críticos (preço, entregável, bump), o veredito máximo é "Revisão".

export const NAO_VISIVEL = 'não visível';

const ehNumero = (v) => typeof v === 'number' && Number.isFinite(v);

const arredondar090 = (v) => Math.max(9.9, Math.round((v - 0.9) / 10) * 10 + 0.9);

// Preço de origem (R$) -> front sugerido, pela tabela de arbitragem Scale:
// R$67 -> R$19,90 · R$97 -> R$27 a R$37 · R$147 -> R$37 a R$47 · R$297 -> R$97.
// Usa-se o piso de cada faixa: impulso puro, sem perder percepção de valor.
function frontSugerido(precoBrl) {
  if (!ehNumero(precoBrl)) return { valor: 19.9, base: 'padrão Franklim (origem não visível)' };
  if (precoBrl >= 297) return { valor: 97, base: 'origem R$297+: front R$97' };
  if (precoBrl >= 147) return { valor: 47, base: 'origem R$147+: front R$47' };
  if (precoBrl >= 97) return { valor: 37, base: 'origem R$97+: front R$37' };
  if (precoBrl >= 67) return { valor: 19.9, base: 'origem R$67: front R$19,90' };
  return { valor: 19.9, base: 'origem abaixo de R$67: pouca margem de arbitragem, front R$19,90' };
}

export function analisarAvancada(entrada = {}) {
  const {
    ativos = 0, dias = 0, dupMax = 1, crescimentoPct = null, var7 = null,
    novos7 = null, contasCheckout = 1, contasMesmoCriativo = 1,
    anunciantesNicho = null, precoBrl = null, preco = null,
    gateways = [], checkoutConhecido = false,
    temVsl = false, temQuiz = false, funil = null, tipo = null,
    dominios = [], dominio = null, dominioProprio = null,
    temBump = null, bumps = [], entregavelPdf = null, dependeVideo = null,
    score = null, status = null, oportunidade = null,
  } = entrada;

  const dominioPrincipal = dominio || (dominios && dominios[0] ? String(dominios[0]).split('/')[0] : null);
  // Domínio próprio: página de vendas com domínio do anunciante, e não um
  // checkout direto de gateway. Se não der para distinguir, fica não visível.
  const dominioProprioCalc = dominioProprio != null ? dominioProprio
    : dominioPrincipal ? !/^(pay\.|checkout\.|app\.|go\.)?(hotmart|kiwify|cakto|kirvano|eduzz|ticto|perfectpay|hubla|braip|monetizze|greenn|payt)\b/i.test(dominioPrincipal) && !/hotmart\.com|kiwify\.com\.br|pay\.cakto|kirvano\.com|eduzz\.com|ticto\.com\.br|perfectpay\.com\.br|hub\.la|braip\.com|monetizze\.com\.br/i.test(dominioPrincipal)
    : null;

  // ---------- Rubrica Franklim (0-10) ----------
  const criterios = [
    {
      chave: 'ativos', nome: 'Anúncios ativos no domínio', maximo: 3,
      pontos: ativos >= 80 ? 3 : ativos >= 31 ? 2 : ativos >= 11 ? 1 : 0,
      justificativa: `${ativos} anúncios ativos (80+ = 3, 31-80 = 2, 11-30 = 1, 1-10 = 0).`,
    },
    {
      chave: 'dias', nome: 'Dias no ar do anúncio mais antigo', maximo: 2,
      pontos: dias > 30 ? 2 : dias >= 7 ? 1 : 0,
      justificativa: `${dias} dias no ar (mais de 30 = 2, 7-30 = 1, menos de 7 = 0).`,
    },
    {
      chave: 'anunciantesNicho', nome: 'Outros anunciantes no mesmo nicho', maximo: 2,
      pontos: anunciantesNicho == null ? null : anunciantesNicho >= 4 ? 2 : anunciantesNicho >= 2 ? 1 : 0,
      justificativa: anunciantesNicho == null
        ? 'não visível: contagem de anunciantes do nicho ainda não calculada.'
        : `${anunciantesNicho} anunciantes no nicho (4+ = 2, 2-3 = 1, só ele = 0).`,
    },
    {
      chave: 'preco', nome: 'Preço de origem', maximo: 2,
      pontos: !ehNumero(precoBrl) ? null : precoBrl > 67 ? 2 : precoBrl >= 37 ? 1 : 0,
      justificativa: !ehNumero(precoBrl)
        ? 'não visível: preço de origem ainda não lido no checkout nem no anúncio.'
        : `${preco || `R$ ${precoBrl}`} de origem (acima de R$67 = 2, R$37-67 = 1, abaixo de R$37 = 0).`,
    },
    {
      chave: 'entregavel', nome: 'Entregável em PDF sem gravar vídeo', maximo: 1,
      pontos: dependeVideo ? 0 : entregavelPdf === true ? 1 : null,
      justificativa: dependeVideo
        ? 'entregável depende de vídeo: 0 pontos e trava Scale.'
        : entregavelPdf === true
          ? 'entregável em PDF, sem precisar gravar vídeo.'
          : 'não visível: formato do entregável ainda não confirmado na página/checkout.',
    },
  ];
  for (const c of criterios) c.visivel = c.pontos != null;

  const notaFranklim = criterios.reduce((t, c) => t + (c.pontos || 0), 0);
  const maximoVisivel = criterios.reduce((t, c) => t + (c.visivel ? c.maximo : 0), 0);
  const parcial = criterios.some((c) => !c.visivel);
  const justificativa = criterios.map((c) => `${c.pontos == null ? '?' : c.pontos}`).join('+')
    + ` = ${notaFranklim}. ` + criterios.map((c) => c.justificativa).join(' ');

  // ---------- Travas Scale ----------
  const travas = [];
  if (ehNumero(dias) && dias < 14) {
    travas.push({
      codigo: 'menos-14-dias', nome: 'Menos de 14 dias no ar',
      detalhe: `Só ${dias} dias no ar: ainda está validando, não modela. Anti-sinal definitivo se houver só 1 ou 2 anúncios (aqui: ${ativos}).`,
    });
  }
  if (dependeVideo) {
    travas.push({
      codigo: 'entregavel-video', nome: 'Entregável depende de vídeo',
      detalhe: 'Produto que exige aparecer em vídeo não é MVP rápido: descarta para modelagem.',
    });
  }
  const dadosEmFalta = [];
  if (!ehNumero(precoBrl)) dadosEmFalta.push('preço de origem');
  if (entregavelPdf !== true && !dependeVideo) dadosEmFalta.push('formato do entregável');
  if (anunciantesNicho == null) dadosEmFalta.push('anunciantes do nicho');
  if (temBump == null) dadosEmFalta.push('order bump no checkout');
  if (dadosEmFalta.length) {
    travas.push({
      codigo: 'dados-em-falta', nome: 'Dados críticos em falta',
      detalhe: `Vai para revisão: ${dadosEmFalta.join(', ')} ${dadosEmFalta.length > 1 ? 'não visíveis' : 'não visível'}. Não decidir em cima de número chutado.`,
    });
  }

  // ---------- Risco de saturação (lê o Score v2, não o substitui) ----------
  // `var7` é absoluto (anúncios a mais/menos em 7 dias): perder 30+ anúncios
  // é queda forte mesmo sem percentagem. No texto, percentagem só quando
  // existe crescimentoPct; senão, "menos N anúncios" (nunca "N%").
  const caindo = status === 'Saturando/caindo' || (ehNumero(crescimentoPct) && crescimentoPct <= -30) || (ehNumero(var7) && var7 <= -30);
  const motivoQueda = status === 'Saturando/caindo' ? 'Score v2 marca Saturando/caindo.'
    : ehNumero(crescimentoPct) ? `Queda de ${crescimentoPct}% na contagem: oferta a encolher.`
    : ehNumero(var7) ? `Menos ${Math.abs(var7)} anúncios em 7 dias: oferta a encolher.`
    : 'Score v2 marca Saturando/caindo.';
  const riscoSaturacao = caindo
    ? { nivel: 'Alto', motivo: motivoQueda }
    : (ehNumero(crescimentoPct) && crescimentoPct < 0) || dupMax >= 20 || contasMesmoCriativo >= 4
      ? { nivel: 'Médio', motivo: dupMax >= 20 ? `Criativo campeão duplicado ${dupMax}x e ${contasMesmoCriativo} contas com o mesmo criativo: muita cópia no ar.` : 'Contagem a cair ou muita concorrência com o mesmo criativo.' }
      : { nivel: 'Baixo', motivo: 'Sem sinal de queda: contagem estável ou a crescer, poucas contas a copiar o criativo.' };

  // ---------- Veredito ----------
  let veredito;
  let acao;
  if (ehNumero(dias) && dias < 14) {
    veredito = 'Descarta'; acao = 'Não modela: ainda está validando. Guarda e revisita quando tiver 14+ dias no ar.';
  } else if (dependeVideo) {
    veredito = 'Descarta'; acao = 'Não modela: entregável depende de vídeo.';
  } else if (dadosEmFalta.includes('preço de origem') || dadosEmFalta.includes('formato do entregável')) {
    veredito = 'Revisão'; acao = 'Não decide ainda: confirma preço e entregável no checkout/página e volta aqui.';
  } else if (notaFranklim >= 8 && dias >= 90 && dominioProprioCalc && temBump) {
    veredito = 'Diamante'; acao = 'Modela hoje: 90+ dias, domínio próprio, bump visível e nota Franklim 8+. Upsell pós-compra só se confirma comprando.';
  } else if (notaFranklim >= 7 && dias >= 60 && dominioProprioCalc && temBump) {
    veredito = 'Ouro'; acao = 'Modela nesta semana: 60+ dias, domínio próprio e pelo menos um bump.';
  } else if (notaFranklim >= 6) {
    veredito = 'Aprovada'; acao = 'Aprovada pelo corte Franklim (>= 6). Modela com o funil sugerido abaixo.';
  } else if (dias >= 30) {
    veredito = 'Média'; acao = 'Sinais mistos: guarda na lista e revisita em 15 dias.';
  } else {
    veredito = 'Descarta'; acao = 'Nota abaixo do corte e sem prova de escala: descarta.';
  }

  // ---------- Plano de funil sugerido (Scale, parte 2) ----------
  const front = frontSugerido(precoBrl);
  const frontValor = front.valor;
  const bumpValor = frontValor <= 19.9 ? 9.9 : frontValor <= 37 ? 14.9 : 19.9;
  const upsell1Valor = arredondar090(frontValor * 0.5);
  const upsell2Valor = upsell1Valor;
  const downsellValor = Math.max(9.9, arredondar090(upsell1Valor * 0.2));
  const ofertaFinalValor = 9.9;
  const planoFunil = {
    front: { valor: frontValor, base: front.base },
    bump: { valor: bumpValor, nome: 'Order bump no checkout', detalhe: 'Dor complementar, marcada no checkout. É aqui que mora o lucro: o front paga o tráfego, o bump paga o lucro.' },
    upsell1: { valor: upsell1Valor, nome: 'Upsell 1 (40-60% do front)', detalhe: 'Dor complementar de quem já comprou: aplicar ou acelerar o resultado do front. Take rate saudável: 15-25%.' },
    upsell2: { valor: upsell2Valor, nome: 'Upsell 2 (igual ao Upsell 1)', detalhe: 'Próximo passo natural de quem aceitou o Upsell 1. Take rate saudável: 20-35% de quem aceitou o Upsell 1.' },
    downsell: { valor: downsellValor, nome: 'Downsell (10-25% do recusado)', detalhe: 'Versão simplificada e imediata do produto recusado (checklist, template), não o mesmo produto com desconto. Take rate saudável: 20-35%.' },
    ofertaFinal: { valor: ofertaFinalValor, nome: 'Oferta Final (preço-impulso)', detalhe: 'Todo mundo passa por ela, aceitando ou recusando o resto. Dor universal do nicho. Take rate saudável: 18-28%.' },
    ticketEsperado: {
      min: Math.round(frontValor * 1.5 * 100) / 100,
      max: Math.round(frontValor * 2.3 * 100) / 100,
      detalhe: 'Meta Scale: ticket médio de 1,5x a 2,3x o front. Em 1,1x o funil não está funcionando. Valores estimados, não medidos.',
    },
    jaTemBump: temBump === true,
    lacunasFunil: [
      temBump !== true ? 'Order bump não confirmado no checkout: adiciona um na tua versão.' : null,
      'Upsell/downsell pós-compra só aparece depois da compra: confirma comprando ou nas reclamações.',
      temQuiz ? 'Já tem quiz: aproveita como pré-venda na tua versão.' : null,
      temVsl ? 'Já tem VSL: a tua versão pode começar por página escrita + PDF, mais rápida de subir.' : null,
    ].filter(Boolean),
  };

  // ---------- Oportunidade de modelagem ----------
  const oportunidadeModelagem = {
    scoreV2: score, statusV2: status, oportunidadeV2: oportunidade,
    texto: veredito === 'Diamante' || veredito === 'Ouro'
      ? `Oferta validada (${dias} dias, ${ativos} anúncios) com preço de origem alto: reposiciona 60-80% abaixo e melhora onde o original é fraco (${temBump ? 'bump já existe' : 'sem bump visível — adiciona um'}).`
      : veredito === 'Aprovada'
        ? 'Aprovada no corte: modela reposicionando o preço para baixo e empilhando valor no entregável.'
        : veredito === 'Revisão'
          ? 'Sem decisão até confirmar os dados em falta: abrir checkout, ver bump e confirmar o entregável.'
          : 'Não é o momento de modelar esta oferta.',
  };

  // ---------- O que verificar à mão ----------
  const verificar = [];
  if (!ehNumero(precoBrl)) verificar.push('Abrir o checkout e ler o preço à vista da oferta original.');
  if (entregavelPdf !== true && !dependeVideo) verificar.push('Abrir a página/checkout e confirmar o formato do entregável (PDF, vídeo, área de membros).');
  if (anunciantesNicho == null) verificar.push('Contar quantos anunciantes rodam o mesmo nicho na Biblioteca.');
  if (temBump == null) verificar.push('Abrir o checkout e ver se há order bump marcado.');
  verificar.push('Depois da compra (ou nas reclamações), mapear upsell e downsell pós-compra.');
  if (veredito === 'Média') verificar.push('Revisitar em 15 dias e recontar anúncios e dias no ar.');

  return {
    fonte: 'Franklim (rubrica 0-10) + Scale (travas, vereditos, funil 1,5-2,3x)',
    notaFranklim, maximoVisivel, parcial, justificativa, criterios,
    travas, dadosEmFalta, veredito, acao, riscoSaturacao,
    oportunidadeModelagem, funil: planoFunil, verificar,
    sinais: {
      ativos, dias, dupMax, crescimentoPct, var7, novos7, contasCheckout,
      contasMesmoCriativo, anunciantesNicho, precoBrl, preco,
      gateways, checkoutConhecido, temVsl, temQuiz, funil, tipo,
      dominio: dominioPrincipal, dominioProprio: dominioProprioCalc,
      temBump, bumps: (bumps || []).slice(0, 6),
      scoreV2: score, statusV2: status,
    },
  };
}

export default analisarAvancada;
