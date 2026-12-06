// Configurações com gerenciador visual de nichos (palavras por idioma), bloqueio e rotina do robô.
import { useState } from 'preact/hooks';
import { html, loja, definir, post, aviso, PAISES } from '../base.mjs';
import { Ic, Chips } from '../ui.mjs';
import { chaves, temWebGPU } from '../ia.mjs';
import { PainelAlertas, PainelExtensao } from './alertas.mjs';
import { useDados } from '../base.mjs';

const IDIOMAS = [['pt', 'Português'], ['es', 'Espanhol'], ['en', 'Inglês']];
const normalizar = (v) => (Array.isArray(v) ? { pt: v } : { ...v });

function ListaPalavras({ palavras, onTroca, placeholder }) {
  const [nova, setNova] = useState('');
  const add = () => { const ps = nova.split(',').map((s) => s.trim()).filter((s) => s && !palavras.includes(s)); if (ps.length) onTroca([...palavras, ...ps]); setNova(''); };
  return html`<div class="chips editaveis">${palavras.map((p) => html`<span class="chip on">${p}<button type="button" aria-label=${'Remover ' + p} onClick=${() => onTroca(palavras.filter((x) => x !== p))}>×</button></span>`)}
    <input value=${nova} onInput=${(e) => setNova(e.target.value)} onKeyDown=${(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} onBlur=${add} placeholder=${placeholder || '+ palavra (Enter)'} /></div>`;
}

// IA no servidor (7 provedores) + chaves que ficam só neste navegador (Gemini/Groq).
// O Chat IA usa a chave do navegador (Gemini/Groq) quando o servidor não tem
// a chave — ver painel/js/telas/chat.mjs. Claude, ChatGPT e Grok só valem no servidor.
// Claude, ChatGPT e Grok só funcionam com a chave no servidor (Vercel + GitHub Secrets);
// sem a chave do provedor escolhido, nada é gerado por IA. Passo a passo: docs/IA-E-APIFY.md.
// Grátis, sem cartão: Gemini, Groq e OpenRouter. DeepSeek é muito barato.
// [id, nome, variável da chave, onde criar a chave, custo]
const PROVEDORES_IA = [
  ['claude', 'Claude (Anthropic)', 'ANTHROPIC_API_KEY', 'https://console.anthropic.com/settings/keys', 'Pago'],
  ['chatgpt', 'ChatGPT (OpenAI)', 'OPENAI_API_KEY', 'https://platform.openai.com/api-keys', 'Pago'],
  ['grok', 'Grok (xAI)', 'XAI_API_KEY', 'https://console.x.ai/', 'Pago'],
  ['gemini', 'Gemini (Google AI Studio)', 'GEMINI_API_KEY', 'https://aistudio.google.com/apikey', 'Grátis'],
  ['groq', 'Groq', 'GROQ_API_KEY', 'https://console.groq.com/keys', 'Grátis'],
  ['deepseek', 'DeepSeek', 'DEEPSEEK_API_KEY', 'https://platform.deepseek.com/api_keys', 'Barata'],
  ['openrouter', 'OpenRouter (modelos grátis)', 'OPENROUTER_API_KEY', 'https://openrouter.ai/keys', 'Grátis'],
];

// Chats web grátis: conversar é grátis, mas não ligam ao minerador sem chave de API.
const CHATS_WEB = [
  ['ChatGPT', 'https://chatgpt.com'],
  ['Claude', 'https://claude.ai'],
  ['Gemini', 'https://gemini.google.com'],
  ['DeepSeek', 'https://chat.deepseek.com'],
];
function PainelIA() {
  const est = useDados('/api/ia/estado');
  const [g, setG] = useState(chaves.gemini), [q, setQ] = useState(chaves.groq);
  const p = est.dados?.provedores || {};
  const ordem = est.dados?.ordem || [];
  const algumLigado = PROVEDORES_IA.some(([id]) => p[id]);
  return html`<div class="painel-box"><div class="pb-cab"><h2>IA</h2></div><div class="pb-corpo col-gap">
    <div class="peq">IA no servidor: ${PROVEDORES_IA.map(([id, nome, , , custo]) => `${nome} (${custo.toLowerCase()}) ${p[id] ? 'ligado' : 'desligado'}`).join(' · ')}.</div>
    ${ordem.length ? html`<div class="peq mut">Ordem do fallback: ${ordem.join(' → ')} (mude com a variável IA_PROVEDOR).</div>` : null}
    ${!algumLigado ? html`<details class="tecnico"><summary>Como ligar a IA no servidor</summary><p class="peq">Defina a chave do provedor que você quer usar nas variáveis da Vercel e nos segredos do GitHub (o passo a passo está em docs/IA-E-APIFY.md). Sem chave, a IA não gera nada.</p></details>` : null}
    <p class="mut peq" style="margin:0">Onde pegar cada chave: ${PROVEDORES_IA.map(([id, nome, , url]) => html`<a href=${url} target="_blank" rel="noopener">${nome}</a>`).reduce((acc, el, i) => i ? html`${acc} · ${el}` : el, '')}. Chaves de Claude, ChatGPT e Grok só valem no servidor.</p>
    <div><h3 class="peq" style="margin:0 0 6px">Sem chave de API</h3>
    <p class="mut peq" style="margin:0">Sem chave, a IA do minerador não gera nada — mas pode conversar grátis no chat web de cada IA (abre noutra aba). O chat web não liga ao minerador: Claude e ChatGPT só entram aqui com chave de API paga. Grátis aqui dentro: Gemini, Groq e OpenRouter (chave grátis, sem cartão).</p>
    <p class="peq" style="margin:6px 0 0">${CHATS_WEB.map(([nome, url]) => html`<a href=${url} target="_blank" rel="noopener">${nome}</a>`).reduce((acc, el, i) => i ? html`${acc} · ${el}` : el, '')}</p></div>
    <p class="mut peq" style="margin:0">Ou salve sua própria chave grátis aqui. Ela fica só neste navegador e é usada quando o servidor não tem IA — inclusive no Chat IA (só Gemini/Groq; Claude, ChatGPT e Grok precisam da chave no servidor).
      Pegue em <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">Google AI Studio</a> ou <a href="https://console.groq.com/keys" target="_blank" rel="noopener">Groq</a>, sem cartão.</p>
    <div class="form-grade"><label class="campo">Chave do Gemini<input type="password" value=${g} onInput=${(e) => setG(e.target.value)} autocomplete="off" /></label>
      <label class="campo">Chave do Groq<input type="password" value=${q} onInput=${(e) => setQ(e.target.value)} autocomplete="off" /></label></div>
    <div class="linha"><button onClick=${() => { chaves.gemini = g.trim(); chaves.groq = q.trim(); aviso('Chaves salvas neste navegador'); }}>Salvar chaves no navegador</button>
      <span class="mut peq">${temWebGPU() ? 'Seu navegador também roda um modelo local (WebGPU).' : ''}</span></div>
    <p class="mut peq" style="margin:0">${est.dados?.aviso || ''}</p></div></div>`;
}

// Apify: mineração da Biblioteca de Anúncios sem o navegador do robô.
function PainelApify() {
  const est = useDados('/api/apify/estado');
  const d = est.dados;
  return html`<div class="painel-box"><div class="pb-cab"><h2>Apify</h2></div><div class="pb-corpo col-gap">
    <div class="peq">Apify: ${d ? (d.configurado ? `ligada (actor ${d.actor})` : 'desligada — sem token') : 'carregando…'}.</div>
    <p class="mut peq" style="margin:0">Para ligar: crie o token em <a href="https://console.apify.com/account/integrations" target="_blank" rel="noopener">Apify → Integrations</a> e defina <code>APIFY_TOKEN</code> como segredo no GitHub e variável na Vercel. O actor pode ser trocado com <code>APIFY_ACTOR_ID</code> (padrão: jmlp/meta-ad-library-scraper). Passo a passo em docs/IA-E-APIFY.md.</p>
    <p class="peq" style="margin:0">Schema do actor jmlp/meta-ad-library-scraper confirmado na Store da Apify (2026-12-06): busca por palavra-chave, só anúncios ativos, mais recentes; custo ≈ US$0,19 por 1.000 anúncios. O input pode ser afinado com <code>APIFY_ACTOR_INPUT</code> (ver docs/IA-E-APIFY.md, secção 4).</p></div></div>`;
}

export function TelaConfig() {
  const { gateways, nuvem, ...base } = loja.config;
  const [c, setC] = useState(JSON.parse(JSON.stringify({ ...base, nichos: Object.fromEntries(Object.entries(base.nichos).map(([k, v]) => [k, normalizar(v)])) })));
  const [aberto, setAberto] = useState(Object.keys(c.nichos)[0] || ''), [lang, setLang] = useState('pt'), [novoNicho, setNovoNicho] = useState(''), [sujo, setSujo] = useState(false);
  const mudar = (patch) => { setC({ ...c, ...patch }); setSujo(true); };
  const rot = c.rotina || {};
  const mudarRot = (patch) => mudar({ rotina: { ...rot, ...patch } });
  const salvar = async () => {
    const nichos = Object.fromEntries(Object.entries(c.nichos).filter(([, v]) => Object.values(v).some((l) => l.length)));
    if (!Object.keys(nichos).length) return aviso('Deixe pelo menos um nicho com palavras');
    const nova = { ...c, nichos };
    await post('/api/config', nova);
    definir({ config: { ...loja.config, ...nova } });
    setSujo(false); aviso('Configurações salvas');
  };
  const num = (rotulo, valor, onChange, dica) => html`<label class="campo">${rotulo}<input type="number" value=${valor} onInput=${(e) => onChange(Number(e.target.value))} />${dica ? html`<small class="mut">${dica}</small>` : null}</label>`;
  return html`
    <div class="cab"><div><h1>Configurações</h1><p>Nichos que o robô minera, o que ignorar e a rotina automática.</p></div>
      <button class="pri" onClick=${salvar} disabled=${!sujo}>${sujo ? 'Salvar alterações' : 'Tudo salvo'}</button></div>
    <div class="grade-config">
      <div class="painel-box"><div class="pb-cab"><h2>Nichos e palavras-chave</h2><span class="mut peq">${Object.keys(c.nichos).length} nichos</span></div>
        <div class="nichos">
          <div class="nichos-lista">${Object.keys(c.nichos).map((n) => html`<button class=${n === aberto ? 'ativo' : ''} onClick=${() => setAberto(n)}>${n}<small class="mut">${Object.values(c.nichos[n]).flat().length}</small></button>`)}
            <form class="nicho-novo" onSubmit=${(e) => { e.preventDefault(); const n = novoNicho.trim(); if (!n || c.nichos[n]) return; mudar({ nichos: { ...c.nichos, [n]: { pt: [], es: [], en: [] } } }); setAberto(n); setNovoNicho(''); }}>
              <input value=${novoNicho} onInput=${(e) => setNovoNicho(e.target.value)} placeholder="+ novo nicho" aria-label="Novo nicho" /></form></div>
          ${aberto && c.nichos[aberto] ? html`<div class="nicho-edit">
            <div class="linha" style="justify-content:space-between"><b>${aberto}</b><button class="fantasma peq" onClick=${() => { const { [aberto]: _, ...resto } = c.nichos; mudar({ nichos: resto }); setAberto(Object.keys(resto)[0] || ''); }}>Excluir nicho</button></div>
            <p class="mut peq">Cada país é buscado no idioma dele: Brasil e Portugal em português, América Latina e Espanha em espanhol, EUA e Reino Unido em inglês.</p>
            <div class="abas">${IDIOMAS.map(([k, n]) => html`<button class=${k === lang ? 'ativo' : ''} onClick=${() => setLang(k)}>${n} <small class="mut">${(c.nichos[aberto][k] || []).length}</small></button>`)}</div>
            <${ListaPalavras} palavras=${c.nichos[aberto][lang] || []} onTroca=${(ps) => mudar({ nichos: { ...c.nichos, [aberto]: { ...c.nichos[aberto], [lang]: ps } } })} />
          </div>` : null}</div></div>
      <div class="col-gap">
        <div class="painel-box"><div class="pb-cab"><h2>Low ticket</h2></div><div class="pb-corpo"><div class="form-grade">
          ${num('Preço máximo de low ticket (R$)', c.precoMaxLowTicket ?? 97, (v) => mudar({ precoMaxLowTicket: v }))}
          ${num('Filtro de preço padrão (R$)', c.precoMaxFiltro ?? 47, (v) => mudar({ precoMaxFiltro: v }))}</div></div></div>
        <${PainelAlertas} config=${c} mudar=${mudar} />
        <${PainelIA} />
        <${PainelApify} />
        <${PainelExtensao} />
        <div class="painel-box"><div class="pb-cab"><h2>Anunciantes ignorados</h2></div><div class="pb-corpo">
          <p class="mut peq" style="margin-top:0">Marcas grandes são reconhecidas sozinhas (site muito acessado, empresa na Wikidata, página gigante, várias páginas no mesmo site sem checkout) e ficam ocultas. Use esta lista para esconder mais alguém (ou o botão de ocultar em cada oferta). Para mostrar de novo, tire o nome daqui: vale na próxima rodada do robô.</p>
          <${ListaPalavras} palavras=${c.bloqueio || []} onTroca=${(b) => mudar({ bloqueio: b })} placeholder="+ marca ou site" /></div></div>
        <div class="painel-box"><div class="pb-cab"><h2>Rotina automática</h2><span class="mut peq">${nuvem ? '4x por dia no GitHub Actions' : 'modo local'}</span></div><div class="pb-corpo col-gap">
          <div class="form-grade">${num('Minutos por rodada', rot.minutosPorRodada ?? 40, (v) => mudarRot({ minutosPorRodada: v }))}
            ${num('Anunciantes recontados', rot.paginasParaAtualizar ?? 35, (v) => mudarRot({ paginasParaAtualizar: v }))}
            ${num('Top de cada nicho recontado', rot.topPorNicho ?? 15, (v) => mudarRot({ topPorNicho: v }))}
            ${num('Anúncios lidos por gateway', rot.maxPorGateway ?? 120, (v) => mudarRot({ maxPorGateway: v }))}
            ${num('Analisar site a partir de (anúncios)', c.minAnunciosParaAnalisar ?? 8, (v) => mudar({ minAnunciosParaAnalisar: v }))}
            ${num('Anúncios lidos por palavra', c.maxAnunciosPorPalavra ?? 80, (v) => mudar({ maxAnunciosPorPalavra: v }))}</div>
          <div class="campo">Países no rodízio<${Chips} opcoes=${PAISES.map(([k]) => [k, k])} valor=${rot.paises || ['BR']} onTroca=${(paises) => mudarRot({ paises })} multi /></div>
          <div class="campo">Gateways no rodízio<${Chips} opcoes=${gateways.map((g) => [g.id, g.nome])} valor=${rot.gateways || gateways.filter((g) => g.regiao === 'BR').map((g) => g.id)} onTroca=${(gws) => mudarRot({ gateways: gws })} multi /></div>
        </div></div>
      </div></div>`;
}
