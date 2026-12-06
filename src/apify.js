// Mineração da Biblioteca de Anúncios via Apify (sem navegador local).
// Actor padrão: jmlp/meta-ad-library-scraper.
// ATENÇÃO — schema NÃO confirmado: a página oficial do actor e a API da Apify não foram
// abertas com sucesso durante o desenvolvimento, por isso o input construído abaixo é uma
// hipótese (campos comuns de scrapers da Biblioteca) e a normalização aceita variantes de
// nomes de campos. Antes de confiar numa rodada, confira o schema de input/output do actor
// em https://apify.com/jmlp/meta-ad-library-scraper e, se for diferente, ponha o input exato
// em APIFY_ACTOR_INPUT (JSON) — ele substitui o input construído. NÃO se deve atribuir a
// este actor o schema de outro actor (ex.: automatic/facebook-ads-library-scraper).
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
// (src/scraper.js), para `salvarAnuncios()` aceitar sem mudanças. Tolerante a variantes
// de nomes de campos (camelCase e snake_case) e a datas em epoch ou AAAA-MM-DD.
// Devolve null quando o item não tem id de anúncio.
export function normalizarApifyItem(item, pais) {
  if (!item || typeof item !== 'object') return null;
  const s = item.snapshot || item.adSnapshot || item.ad_snapshot || {};
  const adId = primeiro(item.adArchiveId, item.ad_archive_id, item.adId, item.ad_id, item.id);
  if (!adId) return null;
  const pageId = primeiro(item.pageId, item.page_id, item.pageID, s.page_id);
  if (!pageId) return null;
  const texto = comoTexto(primeiro(item.adText, item.ad_text, item.text, item.body, s.body?.text, s.text, '')).slice(0, 3000);
  const titulo = comoTexto(primeiro(item.title, s.title, '')).slice(0, 300);
  const link = primeiro(item.linkUrl, item.link_url, item.url, s.link_url, s.linkUrl, null);
  const plataformas = comoLista(primeiro(item.publisherPlatform, item.publisher_platform, item.platforms, []));
  const pagina = {
    uri: primeiro(item.pageProfileUri, item.page_profile_uri, s.page_profile_uri, null),
    foto: primeiro(item.pageProfilePictureUrl, item.page_profile_picture_url, s.page_profile_picture_url, null),
    curtidas: comoNumero(primeiro(item.pageLikeCount, item.page_like_count, s.page_like_count, null)),
    categorias: comoLista(primeiro(item.pageCategories, item.page_categories, s.page_categories, [])).join(', '),
  };
  const ativo = primeiro(item.isActive, item.is_active, item.active, true);
  return {
    ad_id: String(adId),
    page_id: String(pageId),
    page_name: comoTexto(primeiro(item.pageName, item.page_name, s.page_name, '')),
    ativo: ativo ? 1 : 0,
    inicio: comoEpoch(primeiro(item.startDate, item.start_date, item.startDateEpoch, s.start_date)),
    fim: comoEpoch(primeiro(item.endDate, item.end_date, item.endDateEpoch, s.end_date)),
    dup: comoNumero(primeiro(item.collationCount, item.collation_count, item.duplicates, 1)) || 1,
    plataformas: plataformas.join(','),
    formato: comoTexto(primeiro(item.displayFormat, item.display_format, item.format, s.display_format, '')),
    texto,
    titulo,
    link,
    dominio: chaveOferta(link),
    cta: comoTexto(primeiro(item.ctaText, item.cta_text, s.cta_text, '')),
    thumb: primeiro(item.thumbnailUrl, item.thumbnail_url, item.videoPreviewImageUrl, s.video_preview_image_url, s.images?.[0]?.resized_image_url, null),
    video: primeiro(item.videoUrl, item.video_url, item.videoSdUrl, s.videos?.[0]?.video_sd_url, null),
    pagina,
  };
}

// Input construído por palavra/país. Hipótese (schema do actor não confirmado — ver o
// cabeçalho do ficheiro); APIFY_ACTOR_INPUT, quando definido, substitui-o por completo.
export function construirInputApify(palavra, pais, max) {
  return { searchTerms: [palavra], country: String(pais || 'BR').toUpperCase(), limit: Number(max || 150) };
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
