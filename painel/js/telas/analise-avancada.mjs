// Secção "Análise avançada" da página da oferta.
// Recebe `a` = analiseAvancada calculada no servidor (src/analise-avancada.js,
// exposta por detalhePagina em /api/pagina/:id) e `p` = página da oferta.
// Não calcula nada aqui: o painel só apresenta. Se `a` vier vazio (API antiga
// ou oferta sem dados), mostra como pedir a análise de novo, sem inventar.

import { html, brl } from '../base.mjs';

const COR_SELO = { Diamante: 'sobe', Ouro: 'sobe', Aprovada: 'sobe', Média: 'atencao', Descarta: 'cai', Revisão: 'atencao' };

export function AnaliseAvancada({ a, p }) {
  if (!a) {
    return html`<div class="painel-box"><div class="pb-corpo vazio-acao"><b>Análise avançada ainda não disponível para esta oferta</b>
      <p class="mut">A análise Franklim+Scale é calculada no servidor quando a página da oferta abre. Recarrega a página ou corre “Atualizar contagens” e volta aqui.</p>
      <button class="pri" onClick=${() => location.reload()}>Recarregar</button></div></div>`;
  }

  const selo = COR_SELO[a.veredito] || '';
  const funil = a.funil || {};
  const etapas = [
    ['Front', funil.front, 'Preço da tua versão, reposicionado abaixo da origem.'],
    ['Order bump', funil.bump, funil.bump?.detalhe || ''],
    ['Upsell 1', funil.upsell1, funil.upsell1?.detalhe || ''],
    ['Upsell 2', funil.upsell2, funil.upsell2?.detalhe || ''],
    ['Downsell', funil.downsell, funil.downsell?.detalhe || ''],
    ['Oferta Final', funil.ofertaFinal, funil.ofertaFinal?.detalhe || ''],
  ].filter(([, e]) => e && e.valor != null);

  return html`<div class="aa">
    <div class="painel-box aa-hero">
      <div class="aa-nota"><span class="mut peq">Nota Franklim</span>
        <b class="num">${a.notaFranklim}<small> / 10</small></b>
        <span class="mut peq">${a.parcial ? `parcial — só ${a.maximoVisivel} de 10 pontos com dados visíveis` : 'rubrica completa, 0-10'}</span></div>
      <div class="aa-veredito">
        <span class=${'aa-selo aa-' + selo}>${a.veredito}</span>
        <p>${a.acao}</p>
        <p class="mut peq">Score v2 (escala, 0-100): <b class="num">${p?.score ?? a.sinais?.scoreV2 ?? '—'}</b> · ${a.sinais?.statusV2 || p?.status || ''} · Para modelar: <b class="num">${p?.oportunidade ?? a.oportunidadeModelagem?.oportunidadeV2 ?? '—'}</b></p>
      </div>
      <div class="aa-risco"><span class="mut peq">Risco de saturação</span>
        <b>${a.riscoSaturacao?.nivel || '—'}</b>
        <span class="mut peq">${a.riscoSaturacao?.motivo || ''}</span></div>
    </div>

    <p class="mut peq aa-just">${a.justificativa}</p>

    <div class="grade-2">
      <div class="painel-box"><div class="pb-cab"><h2>Rubrica Franklim, critério a critério</h2><span class="mut peq">corte ≥ 6</span></div>
        <div class="pb-corpo aa-criterios">
          ${(a.criterios || []).map((c) => html`<div class="aa-criterio">
            <div class="fator-cab"><span>${c.nome}</span><b class="num">${c.pontos == null ? '?' : c.pontos}<span class="mut">/${c.maximo}</span></b></div>
            <i class="aa-barra"><span style=${`width:${c.pontos == null ? 0 : Math.round((100 * c.pontos) / c.maximo)}%`}></span></i>
            <small class="mut">${c.justificativa}</small></div>`)}
        </div></div>

      <div class="painel-box"><div class="pb-cab"><h2>Travas Scale</h2><span class="mut peq">${(a.travas || []).length ? (a.travas || []).length + ' ativa(s)' : 'nenhuma'}</span></div>
        <div class="pb-corpo">
          ${(a.travas || []).length ? (a.travas || []).map((t) => html`<div class=${t.codigo === 'dados-em-falta' ? 'aviso-atencao' : 'aviso-erro'} style="margin-bottom:8px"><b>${t.nome}</b><div>${t.detalhe}</div></div>`)
            : html`<div class="aviso-ok">Nenhuma trava ativa: dias, entregável e dados críticos passaram.</div>`}
          <div class="secao"><h3>Oportunidade de modelagem</h3>
            <p class="mut">${a.oportunidadeModelagem?.texto || ''}</p></div>
        </div></div>
    </div>

    <div class="painel-box secao"><div class="pb-cab"><h2>Funil sugerido (Scale)</h2><span class="mut peq">ticket esperado ${funil.ticketEsperado ? `${brl(funil.ticketEsperado.min)} – ${brl(funil.ticketEsperado.max)}` : '—'}</span></div>
      <div class="pb-corpo">
        <div class="rolar"><table class="tabela"><thead><tr><th>Etapa</th><th>Preço sugerido</th><th>Porquê</th></tr></thead>
          <tbody>${etapas.map(([nome, e, detalhe]) => html`<tr><td><b>${nome}</b>${e.nome && e.nome !== nome ? html`<div class="mut peq">${e.nome}</div>` : null}</td><td class="dir"><b class="num">${brl(e.valor)}</b></td><td class="mut">${detalhe}</td></tr>`)}
          </tbody></table></div>
        <p class="mut peq" style="margin-top:10px">${funil.ticketEsperado?.detalhe || ''} ${funil.front?.base ? `Front: ${funil.front.base}.` : ''}</p>
        ${(funil.lacunasFunil || []).length ? html`<div class="secao"><h3>Lacunas do funil original</h3><ul class="mut">${funil.lacunasFunil.map((l) => html`<li>${l}</li>`)}</ul></div>` : null}
      </div></div>

    <div class="painel-box secao"><div class="pb-cab"><h2>O que verificar à mão</h2></div>
      <div class="pb-corpo"><ul>${(a.verificar || []).map((v) => html`<li>${v}</li>`)}</ul>
        <p class="mut peq">Fonte: ${a.fonte || 'Franklim + Scale'}. Nenhum número aqui foi inventado: o que não estava visível nos dados coletados ficou marcado como “não visível” e foi para revisão.</p>
      </div></div>
  </div>`;
}

export default AnaliseAvancada;
