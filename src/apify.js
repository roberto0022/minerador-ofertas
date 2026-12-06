// Mineração da Biblioteca de Anúncios via Apify (sem navegador local).
// Actor padrão: jmlp/meta-ad-library-scraper.
// Schema CONFIRMADO na página oficial da Apify Store
// (https://apify.com/jmlp/meta-ad-library-scraper), em 2026-12-06 — ver
// docs/IA-E-APIFY.md, secção 4, para a tabela completa de input/output.
// Input real: keywords (várias) / keyword (uma), searchType ("Any order" ou
// "Exact phrase"), country (padrão "ALL"), activeStatus ("Active only"),
// sortBy ("Impressions: high to low" ou "Most recent"), maxAds (0 = sem
// limite), minDate/maxDate (AAAA-MM-DD), pageIDs, adLibraryUrls.
// Output real por anúncio: ad_archive_id, page_id, page_name, is_active,
// start_date, end_date, publisher_platform, collation_count e snapshot com
// title, body, caption, link_description, cta_text, cta_type, link_url,
// display_format, images, videos, page_like_count. NÃO há spend nem
// reach_estimate na saída (só existem para anúncios políticos) — nada aqui
// depende deles. APIFY_ACTOR_INPUT (JSON) continua a substituir o input
// construído, para afinar campos opcionais (ex.: minDate/maxDate, pageIDs).
// NÃO se deve atribuir a este actor o schema de outro actor
// (ex.: automatic/facebook-ads-library-scraper).
// Custo (Store do actor): ~$0,15 por 1.000 anúncios no Free/Starter
// ($0,14 no Scale+) + ~$0,04 por 1.000 de uso da plataforma — ex.: 1.000
// anúncios ≈ $0,19. Corridas sem anúncios não pagam o scraper.
// Configuração por variáveis de ambiente (nunca no código):
//   APIFY_TOKEN       token da Apify (obrigatório para rodar)
//   APIFY_ACTOR_ID    id do actor (padrão: jmlp/meta-ad-library-scraper)
//   APIFY_ACTOR_INPUT JSON opcional que substitui o input construído por palavra/país
import { salvarAnuncios, salvarBusca, lerConfig } from './db.js';
import { chaveOferta } from './util.js';
import { idiomaDoPais } from './classificador.js';

const log = (...m) => console.log(...m);
export const APIFY_ACTOR_PADRAO = 'jmlp/meta-ad-library-scraper';

export function configApify() {
  return {
    configurado: !!process.env.APIFY_TOKEN,
    actor: process.env.APIFY_ACTOR_ID || APIFY_ACTOR_PADRAO,
    temInputProprio: !!process.env.APIFY_ACTOR_INPUT,
  };
}

// Estado para o painel (nunca expõe o token).
export function estadoApify() {
  const c = configApify();
  return { configurado: c.configurado, actor: c.actor };
}

const primeiro = (...vs) => vs.find((v) => v !== undefined && v !== null && v !== '');
const comoNumero = (v) => (v === undefined || v === null || v === '' || Number.isNaN(Number(v)) ? null : Number(v));

// Data em epoch (segundos): aceita epoch em segundos ou milissegundos, string numérica
// ou data ISO/AAAA-MM-DD. Devolve null quando não dá para interpretar.
function comoEpoch(v) {
  if (v === undefined || v === null || v === '') return null;
  if (typeof v === 'number') return v > 1e12 ? Math.floor(v / 1000) : Math.floor(v);
  const s = String(v).trim();
  if (/^\d+$/.test(s)) { const n = Number(s); return n > 1e12 ? Math.floor(n / 1000) : n; }
  const t = Date.parse(s);
  return Number.isNaN(t) ? null : Math.floor(t / 1000);
}

const comoTexto = (v) => (v === undefined || v === null ? '' : String(v));
const comoLista = (v) => (Array.isArray(v) ? v.map(String) : v ? [String(v)] : []);

// Normaliza um item do dataset da Apify para o mesmo formato do coletor interno
// (src/scraper.js), para `salvarAnuncios()` aceitar sem mudanças. Mapeia os campos
// REAIS do actor jmlp/meta-ad-library-scraper (ver cabeçalho): ad_archive_id,
// page_id, page_name, is_active, start_date, end_date, publisher_platform,
// collation_count e snapshot.{title, body, caption, link_description, cta_text,
// link_url, display_format, images, videos, page_like_count}. Só há tolerância
// de forma, não de nomes inventados: body pode vir como texto ou {text}, e
// images/videos como objetos ou URLs diretas. Campos que NÃO existem na saída:
// spend e reach_estimate (só para anúncios políticos) e page_profile_uri /
// page_categories (não vêm no snapshot) — por isso pagina.uri e categorias
// ficam null/vazio. Devolve null quando o item não tem id de anúncio ou página.
export function normalizarApifyItem(item, pais) {
  if (!item || typeof item !== 'object') return null;
  const s = item.snapshot || {};
  const adId = item.ad_archive_id;
  if (!adId) return null;
  const pageId = item.page_id;
  if (!pageId) return null;
  const corpo = typeof s.body === 'string' ? s.body : (s.body?.text || '');
  const texto = comoTexto(primeiro(corpo, s.caption, s.link_description, '')).slice(0, 3000);
  const titulo = comoTexto(primeiro(s.title, '')).slice(0, 300);
  const link = primeiro(s.link_url, null);
  const plataformas = comoLista(item.publisher_platform);
  const primeiraImagem = Array.isArray(s.images) ? s.images[0] : null;
  const primeiroVideo = Array.isArray(s.videos) ? s.videos[0] : null;
  const urlMidia = (m, chaves) => {
    if (!m) return null;
    if (typeof m === 'string') return m;
    for (const c of chaves) if (m[c]) return m[c];
    return null;
  };
  const pagina = {
    uri: null,
    foto: null,
    curtidas: comoNumero(primeiro(s.page_like_count, null)),
    categorias: '',
  };
  const ativo = primeiro(item.is_active, true);
  return {
    ad_id: String(adId),
    page_id: String(pageId),
    page_name: comoTexto(primeiro(item.page_name, s.page_name, '')),
    ativo: ativo ? 1 : 0,
    inicio: comoEpoch(primeiro(item.start_date, s.start_date)),
    fim: comoEpoch(primeiro(item.end_date, s.end_date)),
    dup: comoNumero(primeiro(item.collation_count, 1)) || 1,
    plataformas: plataformas.join(','),
    formato: comoTexto(primeiro(s.display_format, '')),
    texto,
    titulo,
    link,
    dominio: chaveOferta(link),
    cta: comoTexto(primeiro(s.cta_text, '')),
    thumb: urlMidia(primeiraImagem, ['resized_image_url', 'original_image_url']),
    video: urlMidia(primeiroVideo, ['video_sd_url', 'video_hd_url']),
    pagina,
  };
}

// Input construído por palavra/país, com os campos REAIS do actor
// jmlp/meta-ad-library-scraper (schema confirmado na Store, 2026-12-06):
// keywords (lista — o actor também aceita `keyword` para uma só), searchType
// "Any order", country em maiúsculas ("BR", padrão do actor "ALL"),
// activeStatus "Active only" (só anúncios ativos; "All ads" traria todo o
// histórico, 10-100x mais), sortBy "Most recent" (os mais recentes primeiro)
// e maxAds (0 = sem limite). APIFY_ACTOR_INPUT, quando definido, substitui-o
// por completo (ex.: para minDate/maxDate, pageIDs ou adLibraryUrls).
export function construirInputApify(palavra, pais, max) {
  const keywords = (Array.isArray(palavra) ? palavra : String(palavra || '').split(','))
    .map((p) => String(p).trim()).filter(Boolean);
  return {
    keywords,
    searchType: 'Any order',
    country: String(pais || 'BR').toUpperCase(),
    activeStatus: 'Active only',
    sortBy: 'Most recent',
    maxAds: Number(max || 150),
  };
}

function inputApify(palavra, pais, max) {
  const proprio = process.env.APIFY_ACTOR_INPUT;
  if (proprio) {
    try { return JSON.parse(proprio); }
    catch { throw new Error('APIFY_ACTOR_INPUT não é um JSON válido'); }
  }
  return construirInputApify(palavra, pais, max);
}

// Roda o actor e devolve os itens do dataset. Espera até 120 s pelo fim da run.
export async function rodarActor(input) {
  const { configurado, actor } = configApify();
  if (!configurado) throw new Error('APIFY_TOKEN não configurado: crie o token na Apify e defina-o como segredo/variável (ver docs/IA-E-APIFY.md)');
  const token = process.env.APIFY_TOKEN;
  // Na URL da API a Apify usa "~" no lugar da "/" do id do actor (jmlp~meta-ad-library-scraper).
  const actorUrl = actor.replace('/', '~');
  const entrada = inputApify(input?.palavra, input?.pais, input?.max);
  const r = await fetch(`https://api.apify.com/v2/acts/${encodeURIComponent(actorUrl)}/runs?waitForFinish=120&token=${encodeURIComponent(token)}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(130000),
    body: JSON.stringify(entrada),
  });
  if (!r.ok) throw new Error(`Apify HTTP ${r.status} ao iniciar o actor ${actor}`);
  const run = await r.json();
  const datasetId = run?.data?.defaultDatasetId;
  if (!datasetId) throw new Error('Apify: a run não devolveu dataset (defaultDatasetId)');
  const d = await fetch(`https://api.apify.com/v2/datasets/${datasetId}/items?token=${encodeURIComponent(token)}&limit=10000`,
    { signal: AbortSignal.timeout(60000) });
  if (!d.ok) throw new Error(`Apify HTTP ${d.status} ao ler o dataset ${datasetId}`);
  const itens = await d.json();
  if (!Array.isArray(itens)) throw new Error('Apify: o dataset não devolveu uma lista de anúncios');
  return itens;
}

// Palavras do nicho no idioma do país (igual a src/tarefa.js).
function palavrasDoNicho(config, nicho, pais) {
  const v = config.nichos[nicho];
  if (!v) return null;
  if (Array.isArray(v)) return v;
  const lang = idiomaDoPais(pais);
  return v[lang] || v.pt || Object.values(v)[0] || [];
}

// Tarefa `apify` (src/tarefa.js): por palavra/país corre o actor, grava os anúncios com
// salvarAnuncios + salvarBusca e devolve contagens. Sem navegador (não usa Playwright).
export async function minerarApify(_ctx, o) {
  const paises = String(o.pais || 'BR').split(',').map((x) => x.trim().toUpperCase()).filter(Boolean);
  if (paises.length > 1) { for (const p of paises) await minerarApify(_ctx, { ...o, pais: p }); return; }
  const config = await lerConfig();
  let tarefas = [];
  if (typeof o.palavras === 'string') {
    tarefas = [{ nicho: typeof o.nicho === 'string' ? o.nicho : 'Avulso', palavras: o.palavras.split(',').map((s) => s.trim()).filter(Boolean) }];
  } else {
    const nichos = typeof o.nicho === 'string' ? [o.nicho] : Object.keys(config.nichos);
    for (const n of nichos) {
      if (!config.nichos[n]) throw new Error(`Nicho "${n}" não existe na configuração`);
      tarefas.push({ nicho: n, palavras: palavrasDoNicho(config, n, o.pais) });
    }
  }
  const max = Number(o.max || config.maxAnunciosPorPalavra || 150);
  const resultado = [];
  for (const { nicho, palavras } of tarefas) {
    for (const palavra of palavras) {
      log(`> Apify: buscando "${palavra}" (${o.pais})...`);
      const itens = await rodarActor({ palavra, pais: o.pais, max });
      const anuncios = itens.map((it) => normalizarApifyItem(it, o.pais)).filter(Boolean);
      await salvarAnuncios(anuncios, { nicho, palavra, pais: o.pais });
      await salvarBusca({ palavra, nicho, pais: o.pais, total: itens.length, coletados: anuncios.length });
      log(`  Apify: ${anuncios.length} anúncios gravados de ${itens.length} itens (${o.pais})`);
      resultado.push({ palavra, nicho, pais: o.pais, total: itens.length, coletados: anuncios.length });
    }
  }
  return resultado;
}
