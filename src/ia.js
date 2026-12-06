// Camada de IA. Provedores selecionáveis por IA_PROVEDOR (lista separada por vírgula, ex.:
// "claude,chatgpt,grok,gemini,groq,deepseek,openrouter"); sem IA_PROVEDOR vale a ordem
// padrão abaixo e o `gerar()` tenta cada provedor com chave, na ordem configurada, até um responder.
// Grátis (chave grátis, sem cartão): Gemini, Groq e OpenRouter (modelos :free). DeepSeek é
// muito barato e contas novas podem trazer um crédito inicial (não garantido — ver
// docs/IA-E-APIFY.md). Claude e ChatGPT são pagos e não têm API sem chave.
// Sem chave ou com a cota esgotada, devolve o prompt pronto para copiar (a interface ainda
// pode tentar o modelo no navegador). Nada funciona sem a chave do provedor escolhido.
// Cache obrigatório: cada resultado fica salvo em ia_cache e nunca é gerado duas vezes.
// Exceção: `chat()` (Chat IA do painel) não usa cache — cada mensagem vai ao provedor
// escolhido e a conversa fica só na sessão do navegador, sem gravar na base.
import crypto from 'node:crypto';
import { get, run, agora } from './db.js';

const GEMINI_MODELOS = (process.env.GEMINI_MODELO || 'gemini-2.5-flash,gemini-2.0-flash').split(',');
const GROQ_MODELOS = (process.env.GROQ_MODELO || 'llama-3.3-70b-versatile,llama-3.1-8b-instant').split(',');
const hoje = () => new Date().toISOString().slice(0, 10);

// Ordem padrão do fallback. IA_PROVEDOR reordena (e pode restringir) a lista; nomes
// desconhecidos são ignorados e os provedores fora da lista entram depois, na ordem padrão.
const ORDEM_PADRAO = ['claude', 'chatgpt', 'grok', 'gemini', 'groq', 'deepseek', 'openrouter'];
export function ordemProvedores() {
  const pedido = String(process.env.IA_PROVEDOR || '').split(',').map((s) => s.trim().toLowerCase()).filter((s) => ORDEM_PADRAO.includes(s));
  return [...new Set([...pedido, ...ORDEM_PADRAO])];
}

export const provedores = () => ({
  claude: !!process.env.ANTHROPIC_API_KEY,
  chatgpt: !!process.env.OPENAI_API_KEY,
  grok: !!process.env.XAI_API_KEY,
  gemini: !!process.env.GEMINI_API_KEY,
  groq: !!process.env.GROQ_API_KEY,
  deepseek: !!process.env.DEEPSEEK_API_KEY,
  openrouter: !!process.env.OPENROUTER_API_KEY,
});
export const chaveCache = (tarefa, entrada) => tarefa + ':' + crypto.createHash('sha1').update(typeof entrada === 'string' ? entrada : JSON.stringify(entrada)).digest('hex').slice(0, 24);

export async function lerCache(chave) {
  const r = await get('SELECT saida, provedor, quando FROM ia_cache WHERE chave = ?', [chave]);
  return r ? { resultado: JSON.parse(r.saida), provedor: r.provedor, quando: r.quando, doCache: true } : null;
}
export async function salvarCache(chave, tarefa, resultado, provedor) {
  await run(`INSERT INTO ia_cache (chave, tarefa, saida, provedor, quando) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(chave) DO UPDATE SET saida = excluded.saida, provedor = excluded.provedor, quando = excluded.quando`, [chave, tarefa, JSON.stringify(resultado), provedor, agora()]);
}
async function contar(nome) {
  await run(`INSERT INTO uso_diario (data, chave, valor) VALUES (?, ?, 1) ON CONFLICT(data, chave) DO UPDATE SET valor = uso_diario.valor + 1`, [hoje(), 'ia_' + nome]).catch(() => {});
}

// Extrai JSON mesmo se o modelo cercar com ```json.
function lerJSON(txt) {
  const t = String(txt || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  try { return JSON.parse(t); } catch { const m = t.match(/[[{][\s\S]*[\]}]/); if (m) return JSON.parse(m[0]); throw new Error('resposta da IA não é JSON'); }
}

// Claude (Anthropic Messages API; não é OpenAI-compatible: outro formato de pedido e resposta).
async function claude(prompt, json) {
  const modelo = process.env.ANTHROPIC_MODELO || 'claude-sonnet-4-5';
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
    signal: AbortSignal.timeout(15000),
    body: JSON.stringify({ model: modelo, max_tokens: 4000, messages: [{ role: 'user', content: prompt }] }),
  });
  if (!r.ok) throw new Error(`Claude HTTP ${r.status}${r.status === 429 ? ' (cota esgotada)' : ''}`);
  const d = await r.json();
  return (d.content || []).map((p) => p.text || '').join('') || '';
}

// Chamadas OpenAI-compatible (mesmo formato de pedido/resposta): ChatGPT e Grok.
// `url` e `key` mudam; o modelo vem da variável de cada provedor.
async function openAICompativel({ url, key, modelo, prompt, json, nome }) {
  const r = await fetch(url, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(15000),
    body: JSON.stringify({ model: modelo, temperature: 0.8, messages: [{ role: 'user', content: prompt }], ...(json ? { response_format: { type: 'json_object' } } : {}) }),
  });
  if (!r.ok) throw new Error(`${nome} HTTP ${r.status}${r.status === 429 ? ' (cota esgotada)' : ''}`);
  const d = await r.json();
  return d.choices?.[0]?.message?.content || '';
}

async function chatgpt(prompt, json) {
  return openAICompativel({ url: 'https://api.openai.com/v1/chat/completions', key: process.env.OPENAI_API_KEY,
    modelo: process.env.OPENAI_MODELO || 'gpt-4o-mini', prompt, json, nome: 'ChatGPT' });
}

async function grok(prompt, json) {
  return openAICompativel({ url: 'https://api.x.ai/v1/chat/completions', key: process.env.XAI_API_KEY,
    modelo: process.env.XAI_MODELO || 'grok-4', prompt, json, nome: 'Grok' });
}

// DeepSeek (OpenAI-compatible; muito barato — ver docs/IA-E-APIFY.md sobre o crédito inicial).
async function deepseek(prompt, json) {
  return openAICompativel({ url: 'https://api.deepseek.com/v1/chat/completions', key: process.env.DEEPSEEK_API_KEY,
    modelo: process.env.DEEPSEEK_MODELO || 'deepseek-chat', prompt, json, nome: 'DeepSeek' });
}


// OpenRouter, só modelos grátis. NÃO usa `response_format: json_object`: o router
// `openrouter/free` escolhe entre modelos :free que rodam com frequência, e nem todos
// aceitam esse campo — sem ele, o JSON vem no texto e `lerJSON()` extrai-o na mesma.
// Modelo padrão `openrouter/free` (router sobre os modelos grátis atuais); troque por um
// modelo `:free` específico com OPENROUTER_MODELO (lista em openrouter.ai/models?free=true).
// Limite do plano grátis: 50 pedidos/dia (20/min) sem comprar créditos.
async function openrouter(prompt, json) {
  const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}` },
    signal: AbortSignal.timeout(15000),
    body: JSON.stringify({ model: process.env.OPENROUTER_MODELO || 'openrouter/free', temperature: 0.8, messages: [{ role: 'user', content: prompt }] }),
  });

  if (!r.ok) throw new Error(`OpenRouter HTTP ${r.status}${r.status === 429 ? ' (limite grátis do dia esgotado: 50 pedidos/dia)' : ''}`);

  const d = await r.json();

  return d.choices?.[0]?.message?.content || '';
}

async function gemini(prompt, json) {
  const k = process.env.GEMINI_API_KEY;
  let ultimo;
  for (const modelo of GEMINI_MODELOS) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent?key=${k}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(15000),
      body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { temperature: 0.8, ...(json ? { responseMimeType: 'application/json' } : {}) } }),
    });
    if (r.status === 404) { ultimo = new Error(`modelo ${modelo} indisponível`); continue; }
    if (!r.ok) throw new Error(`Gemini HTTP ${r.status}${r.status === 429 ? ' (cota grátis do dia esgotada)' : ''}`);
    const d = await r.json();
    return d.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || '';
  }
  throw ultimo;
}

async function groq(prompt, json) {
  let ultimo;
  for (const modelo of GROQ_MODELOS) {
    const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.GROQ_API_KEY}` }, signal: AbortSignal.timeout(15000),
      body: JSON.stringify({ model: modelo, temperature: 0.8, messages: [{ role: 'user', content: prompt }], ...(json ? { response_format: { type: 'json_object' } } : {}) }),
    });
    if (r.status === 404 || r.status === 400) { ultimo = new Error(`modelo ${modelo} indisponível`); continue; }
    if (!r.ok) throw new Error(`Groq HTTP ${r.status}${r.status === 429 ? ' (cota grátis esgotada)' : ''}`);
    const d = await r.json();
    return d.choices?.[0]?.message?.content || '';
  }
  throw ultimo;
}

// Gera (ou lê do cache). validar(resultado) pode lançar erro para recusar resposta incompleta.
export async function gerar({ tarefa, entrada, prompt, json = true, validar = () => {} }) {
  const chave = chaveCache(tarefa, entrada);
  const cache = await lerCache(chave);
  if (cache) return cache;
  const p = provedores(), erros = [];
  const FUNCOES = { claude, chatgpt, grok, gemini, groq, deepseek, openrouter };
  // Prazo global do fallback (~50 s): cada provedor tem 15 s, mas 7
  // provedores a 15 s dariam 105 s e morreriam no limite de 60 s da Vercel.
  // Passado o prazo, os restantes são saltados em vez de tentar na mesma.
  const fimPrazo = Date.now() + 50000;
  for (const nome of ordemProvedores()) {
    const fn = FUNCOES[nome];
    if (!p[nome]) continue;
    if (Date.now() > fimPrazo) { erros.push(`${nome}: sem tempo (prazo global de 50 s)`); continue; }
    try {
      const txt = await fn(prompt, json);
      const resultado = json ? lerJSON(txt) : txt;
      validar(resultado);
      await contar(nome);
      await salvarCache(chave, tarefa, resultado, nome);
      return { resultado, provedor: nome, doCache: false };
    } catch (e) { erros.push(`${nome}: ${e.message}`); }
  }
  return { semIA: true, prompt, chave, erros };
}

// ---------- Chat IA do painel ----------
// Nomes e variáveis de ambiente por provedor (só o NOME da variável vai para a
// mensagem de erro — o valor da chave nunca sai daqui, nem para logs).
export const NOME_PROVEDOR = { claude: 'Claude', chatgpt: 'ChatGPT', grok: 'Grok', gemini: 'Gemini', groq: 'Groq', deepseek: 'DeepSeek', openrouter: 'OpenRouter' };

// Custo: 'Grátis' = chave grátis sem cartão (Gemini, Groq, OpenRouter :free);
// 'Barata' = DeepSeek (API muito barata; crédito inicial de conta nova não é garantido);
// 'Pago' = Claude, ChatGPT e Grok (API paga, sem versão grátis).
export const CUSTO_PROVEDOR = { claude: 'Pago', chatgpt: 'Pago', grok: 'Pago', gemini: 'Grátis', groq: 'Grátis', deepseek: 'Barata', openrouter: 'Grátis' };
export const CHAVE_PROVEDOR = { claude: 'ANTHROPIC_API_KEY', chatgpt: 'OPENAI_API_KEY', grok: 'XAI_API_KEY', gemini: 'GEMINI_API_KEY', groq: 'GROQ_API_KEY', deepseek: 'DEEPSEEK_API_KEY', openrouter: 'OPENROUTER_API_KEY' };

// Conversa livre com um provedor. `mensagens` é [{ papel: 'usuario'|'ia', texto }]
// (a última é a pergunta atual); só as últimas 10 trocas entram no prompt e cada
// texto é cortado a 2000 caracteres, para a conversa não estourar o contexto.
// Sem cache: a mesma pergunta duas vezes chama o provedor duas vezes. Sem a chave
// do provedor escolhido, lança um erro claro em pt-BR (nunca devolve a chave).
export async function chat({ provedor, mensagens }) {
  const p = provedores();
  const FUNCOES = { claude, chatgpt, grok, gemini, groq, deepseek, openrouter };
  let nome = String(provedor || '').trim().toLowerCase();
  if (!ORDEM_PADRAO.includes(nome)) nome = ordemProvedores().find((n) => p[n]) || '';
  if (!nome) throw new Error('Nenhuma IA configurada: põe a chave de um provedor (ex.: ANTHROPIC_API_KEY para o Claude) nas variáveis da Vercel (Production) e nos segredos do GitHub. Passo a passo em docs/IA-E-APIFY.md.');
  if (!p[nome]) throw new Error(`${NOME_PROVEDOR[nome]} não configurado: põe ${CHAVE_PROVEDOR[nome]} nas variáveis da Vercel (Production) e nos segredos do GitHub. Passo a passo em docs/IA-E-APIFY.md.`);
  const lista = (Array.isArray(mensagens) ? mensagens : []).slice(-20).map((m) => ({
    papel: (m.papel === 'ia' || m.role === 'assistant') ? 'ia' : 'usuario',
    texto: String(m.texto || m.content || '').trim().slice(0, 2000),
  })).filter((m) => m.texto);
  if (!lista.length || lista[lista.length - 1].papel !== 'usuario') throw new Error('escreva uma mensagem para a IA');
  const conversa = lista.map((m) => `${m.papel === 'ia' ? 'Assistente' : 'Você'}: ${m.texto}`).join('\n\n');
  const prompt = `Você é o assistente do Minerador, um painel de ofertas low ticket da Biblioteca de Anúncios da Meta. Responda em português do Brasil, de forma direta e prática, com passos curtos. Ajude com: analisar ofertas e criativos, escrever hooks, copies e roteiros, sugerir nichos e preços, e explicar o funil (front, bump, upsell). Não invente números de anúncios, preços ou resultados — se não souber, diga o que verificar à mão.\n\n${conversa}`.slice(0, 12000);
  let txt;
  try {
    txt = await FUNCOES[nome](prompt, false);
  } catch (e) {
    throw new Error(e.message.startsWith(NOME_PROVEDOR[nome]) ? e.message : `${NOME_PROVEDOR[nome]}: ${e.message}`);
  }
  txt = String(txt || '').trim();
  if (!txt) throw new Error(`${NOME_PROVEDOR[nome]} devolveu uma resposta vazia — tente de novo`);
  await contar(nome);
  return { resposta: txt, provedor: nome };
}

// ---------- tarefas de IA ----------
export const AVISO_GEMINI = 'No nível grátis do Gemini o Google pode usar os textos enviados para melhorar os modelos. Não envie dados pessoais.';

export function promptAnaliseCriativo(ad, transcricao) {
  return `Você é um estrategista de anúncios de infoprodutos low ticket. Analise o criativo abaixo (anúncio da Biblioteca de Anúncios da Meta, ${ad.dup || 1} cópias ativas, ${ad.dias ?? '?'} dias no ar).
Responda APENAS um JSON em português do Brasil com estas chaves:
{"hook": "a frase/ideia dos 3 primeiros segundos", "angulo": "o ângulo de venda", "promessa": "a promessa principal", "publico": "quem é o público e o momento de vida",
 "dor": "a dor ou desejo explorado", "mecanismo": "o mecanismo ou método único (se houver)", "objecoes": ["objeções que o criativo quebra"],
 "provas": ["provas e gatilhos usados"], "cta": "a chamada para ação", "formato": "formato do criativo (UGC, depoimento, tela dividida, texto na tela...)",
 "estrutura": [{"tempo": "0-3s", "parte": "hook", "descricao": "..."}], "por_que_funciona": "2 frases", "como_modelar": ["3 ideias para criar uma versão NOVA sem copiar"]}

Título: ${ad.titulo || '-'}
Texto do anúncio: ${(ad.texto || '').slice(0, 2500)}
${transcricao ? `Transcrição do vídeo: ${transcricao.slice(0, 6000)}` : 'Sem transcrição do vídeo (analise pelo texto).'}`;
}

export const validarAnalise = (r) => { if (!r || typeof r !== 'object' || !r.hook || !r.promessa) throw new Error('análise incompleta'); };

const GERADORES = {
  hooks: ['10 hooks', 'Escreva 10 hooks (ganchos dos 3 primeiros segundos) novos e variados: pergunta, choque, curiosidade, prova, contraste. JSON: {"hooks": ["..."]}'],
  roteiros: ['3 roteiros', 'Escreva 3 roteiros de vídeo de 30 a 45 segundos com tempos. JSON: {"roteiros": [{"titulo": "...", "cenas": [{"tempo": "0-3s", "fala": "...", "visual": "..."}]}]}'],
  copies: ['5 copies', 'Escreva 5 textos de anúncio (legenda) curtos, cada um com título de até 40 caracteres. JSON: {"copies": [{"titulo": "...", "texto": "..."}]}'],
  ugc: ['brief de UGC', 'Escreva um brief para uma criadora de conteúdo UGC gravar o vídeo: perfil da pessoa, cenário, roupa, tom, falas-chave, takes e o que evitar. JSON: {"perfil": "...", "cenario": "...", "tom": "...", "falas": ["..."], "takes": ["..."], "evitar": ["..."]}'],
  storyboard: ['storyboard', 'Monte um storyboard de 6 a 8 quadros para um vídeo curto. JSON: {"quadros": [{"n": 1, "tempo": "0-3s", "imagem": "o que aparece", "texto_tela": "...", "fala": "..."}]}'],
};
export const TIPOS_GERACAO = Object.fromEntries(Object.entries(GERADORES).map(([k, v]) => [k, v[0]]));

export function promptGeracao(tipo, analise, produto) {
  const [, pedido] = GERADORES[tipo] || GERADORES.hooks;
  return `Você é copywriter de anúncios de infoprodutos low ticket no Brasil. Use a análise de um criativo vencedor apenas como REFERÊNCIA de estrutura e ângulo:
${JSON.stringify(analise).slice(0, 4000)}

Crie material NOVO para o produto: ${produto || '[produto do usuário]'}. Modelar, nunca copiar: não repita frases, nomes ou promessas da referência.
${pedido}
Responda APENAS o JSON, em português do Brasil.`;
}
