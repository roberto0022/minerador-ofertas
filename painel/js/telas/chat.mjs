// Chat IA: conversa direta com Claude, ChatGPT, Grok, Gemini, Groq, DeepSeek ou OpenRouter dentro do painel.
// Grátis (chave grátis, sem cartão): Gemini, Groq e OpenRouter. DeepSeek é muito barato.
// Claude e ChatGPT não têm API grátis: sem chave paga, só no chat web (secção "Sem chave de API").
// A conversa fica só nesta sessão (nada é gravado na base nem cacheado no servidor).
// Sem a chave do provedor escolhido, o servidor devolve um erro claro em pt-BR.
import { useEffect, useRef, useState } from 'preact/hooks';
import { html, post, useDados } from '../base.mjs';
import { chatNavegador } from '../ia.mjs';

const PROVEDORES = [
  ['auto', 'Automático (primeiro com chave)'],
  ['claude', 'Claude (Anthropic)'],
  ['chatgpt', 'ChatGPT (OpenAI)'],
  ['grok', 'Grok (xAI)'],
  ['gemini', 'Gemini (Google)'],
  ['groq', 'Groq'],
  ['deepseek', 'DeepSeek'],
  ['openrouter', 'OpenRouter (modelos grátis)'],
];

// Custo de cada provedor (o servidor só devolve ligado/desligado; o custo é fixo).
const CUSTO = { claude: 'Pago', chatgpt: 'Pago', grok: 'Pago', gemini: 'Grátis', groq: 'Grátis', deepseek: 'Barata', openrouter: 'Grátis' };

// Chats web grátis: conversar é grátis, mas não ligam ao minerador sem chave de API.
const CHATS_WEB = [
  ['ChatGPT', 'https://chatgpt.com', 'grátis para conversar'],
  ['Claude', 'https://claude.ai', 'grátis para conversar'],
  ['Gemini', 'https://gemini.google.com', 'grátis para conversar'],
  ['DeepSeek', 'https://chat.deepseek.com', 'grátis para conversar'],
];
const NOME = Object.fromEntries(PROVEDORES);
const SUGESTOES = [
  'Analise esta oferta para mim: o que torna o criativo forte?',
  'Escreva 5 hooks novos para um kit de atividades infantis em PDF, R$19,90.',
  'Que nicho low ticket devo minerar hoje e por quê?',
];

export function TelaChat() {
  const est = useDados('/api/ia/estado');
  const [provedor, setProvedor] = useState('auto');
  const [msgs, setMsgs] = useState([]);
  const [texto, setTexto] = useState('');
  const [pensando, setPensando] = useState(false);
  const [erro, setErro] = useState('');
  const fim = useRef(null);
  useEffect(() => { fim.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [msgs, pensando]);
  const p = est.dados?.provedores || {};
  const algumLigado = PROVEDORES.slice(1).some(([id]) => p[id]);
  const enviar = async (txt) => {
    const mensagem = String(txt ?? texto).trim();
    if (!mensagem || pensando) return;
    setTexto(''); setErro('');
    const nova = [...msgs, { papel: 'usuario', texto: mensagem }];
    setMsgs(nova); setPensando(true);
    try {
      const r = await post('/api/ia/chat', { provedor, mensagem, historico: msgs.slice(-20) });
      setMsgs([...nova, { papel: 'ia', texto: r.resposta, provedor: r.provedor }]);
    } catch (e) {
      // Sem chave no servidor, tenta a chave guardada neste navegador
      // (Gemini/Groq, em Configurações → IA): a chave fica só no navegador,
      // nunca vai para o servidor, logs ou base. Claude, ChatGPT e Grok não
      // têm chave no navegador e precisam da chave no servidor.
      if (/não configurado/i.test(e.message) && ['gemini', 'groq', 'auto'].includes(provedor)) {
        const promptConversa = `Você é o assistente do Minerador, um painel de ofertas low ticket da Biblioteca de Anúncios da Meta. Responda em português do Brasil, de forma direta e prática, com passos curtos.\n\n${nova.map((m) => `${m.papel === 'ia' ? 'Assistente' : 'Você'}: ${m.texto}`).join('\n\n')}`;
        const nav = await chatNavegador(promptConversa);
        if (nav.texto) setMsgs([...nova, { papel: 'ia', texto: nav.texto, provedor: nav.provedor, origem: 'navegador' }]);
        else setErro(e.message + ' Também não consegui com a chave deste navegador' + (nav.erros?.length ? ` (${nav.erros.join('; ')}).` : '.') + ' Guarde a chave do Gemini ou do Groq em Configurações → IA.');
      } else setErro(e.message);
    }
    setPensando(false);
  };
  return html`<div class="cab"><div><h1>Chat IA</h1><p>Converse direto com Claude, ChatGPT, Grok, Gemini ou Groq, sem sair do painel. Pergunte sobre ofertas, criativos, nichos e funis.</p></div>
      <button type="button" onClick=${() => { setMsgs([]); setErro(''); }}>Nova conversa</button></div>
    <div class="grade-2">
      <div class="painel-box"><div class="pb-cab"><h2>Conversa</h2><span class="mut peq">${msgs.length ? `${msgs.length} ${msgs.length === 1 ? 'mensagem' : 'mensagens'} · só nesta sessão` : 'só nesta sessão'}</span></div>
        <div class="pb-corpo col-gap">
          <label class="campo">Provedor<select value=${provedor} onChange=${(e) => setProvedor(e.target.value)} disabled=${pensando}>
            ${PROVEDORES.map(([id, nome]) => html`<option value=${id}>${nome}${id !== 'auto' ? ` · ${CUSTO[id]}${p[id] ? ' · ligado' : ' · sem chave'}` : ''}</option>`)}</select></label>
          <div class="chat-lista" aria-live="polite">
            ${!msgs.length ? html`<p class="mut peq" style="margin:0">Nenhuma mensagem ainda. Comece por uma sugestão abaixo ou escreva a sua pergunta.</p>
              <div class="chips">${SUGESTOES.map((s) => html`<button type="button" class="chip" onClick=${() => enviar(s)}>${s}</button>`)}</div>` : null}
            ${msgs.map((m) => html`<div class=${'chat-msg ' + (m.papel === 'usuario' ? 'eu' : 'ia')}>
              ${m.papel === 'ia' ? html`<span class="chat-tag">${NOME[m.provedor] || 'IA'}${m.origem === 'navegador' ? ' · sua chave' : ''}</span>` : null}
              <p>${m.texto}</p></div>`)}
            ${pensando ? html`<div class="chat-msg ia"><span class="chat-tag">${provedor === 'auto' ? 'IA' : NOME[provedor]}</span><p class="mut">a pensar…</p></div>` : null}
            <div ref=${fim}></div>
          </div>
          ${erro ? html`<div class="aviso-erro" role="alert">${erro}</div>` : null}
          <div class="chat-envio">
            <textarea value=${texto} onInput=${(e) => setTexto(e.target.value)} disabled=${pensando}
              onKeyDown=${(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); enviar(); } }}
              placeholder="Escreva a sua pergunta… (Enter envia, Shift+Enter quebra a linha)" aria-label="Mensagem para a IA" style="min-height:64px" />
            <button class="pri" onClick=${() => enviar()} disabled=${pensando || !texto.trim()}>${pensando ? 'A pensar…' : 'Enviar'}</button>
          </div>
          <p class="mut peq" style="margin:0">Cada resposta gasta a cota do provedor escolhido. Não envie dados pessoais — no nível grátis do Gemini o Google pode usar os textos para melhorar os modelos.</p>
        </div></div>
      <div class="painel-box"><div class="pb-cab"><h2>Provedores</h2></div><div class="pb-corpo col-gap">
        <div class="peq">IA no servidor: ${PROVEDORES.slice(1).map(([id, nome]) => `${nome.split(' (')[0]} (${CUSTO[id].toLowerCase()}) ${p[id] ? 'ligado' : 'desligado'}`).join(' · ')}.</div>
        ${!algumLigado ? html`<div class="aviso-erro" role="alert">Nenhuma IA ligada no servidor. O chat tenta a chave do Gemini ou do Groq guardada neste navegador (Configurações → IA); Claude, ChatGPT e Grok precisam da chave no servidor.</div>` : null}
        <p class="peq" style="margin:0">Para ligar: crie a chave no site do provedor e defina-a como variável <b>Production</b> na Vercel e como segredo no GitHub (depois faça novo deploy na Vercel). Chaves: Claude <code>ANTHROPIC_API_KEY</code>, ChatGPT <code>OPENAI_API_KEY</code>, Grok <code>XAI_API_KEY</code>, Gemini <code>GEMINI_API_KEY</code>, Groq <code>GROQ_API_KEY</code>, DeepSeek <code>DEEPSEEK_API_KEY</code>, OpenRouter <code>OPENROUTER_API_KEY</code>. Grátis, sem cartão: Gemini, Groq e OpenRouter. Passo a passo em docs/IA-E-APIFY.md e o estado de cada um em <a href="/config">Configurações → IA</a>.</p>
        <p class="mut peq" style="margin:0">Com “Automático”, o painel usa o primeiro provedor com chave, na ordem de <code>IA_PROVEDOR</code> (padrão: Claude → ChatGPT → Grok → Gemini → Groq → DeepSeek → OpenRouter). Cada resposta mostra qual provedor respondeu.</p>
        <p class="mut peq" style="margin:0">Sem chave no servidor, o chat tenta a chave do Gemini ou do Groq guardada neste navegador (Configurações → IA). A chave fica só no navegador e nunca vai para o servidor.</p>

        <div><h3 class="peq" style="margin:0 0 6px">Sem chave de API</h3>
        <p class="mut peq" style="margin:0">Sem chave, o chat do minerador não responde — mas pode conversar grátis no chat web de cada IA (abre noutra aba). O chat web não liga ao minerador: para a IA analisar ofertas aqui dentro, é preciso a chave de API do provedor.</p>
        <p class="peq" style="margin:6px 0 0">${CHATS_WEB.map(([nome, url, nota]) => html`<a href=${url} target="_blank" rel="noopener">${nome}</a> <span class="mut">(${nota})</span>`).reduce((acc, el, i) => i ? html`${acc} · ${el}` : el, '')}</p></div>
      </div></div>
    </div>`;
}
