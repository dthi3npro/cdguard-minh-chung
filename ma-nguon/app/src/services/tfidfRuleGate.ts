import corpus from '../data/faq_corpus.json';
import { classifyDialogueIntent, type DialogueIntent } from './localDialogueService';

export const MIN_CHAT_DOMAIN_COSINE = 0.04;
export type FaqBand = 'low' | 'medium' | 'high' | 'very_high';
type FaqEntry = typeof corpus[number];

export const chatPlain = (text: string) => text.normalize('NFKC').normalize('NFD')
  .replace(/[\u0300-\u036f\u200b-\u200f\ufeff]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();

const stop = new Set('toi minh ban cua cho la va thi ma co khong nay duoc de khi the nao gi mot nhung cac hay ve tu trong da dang neu sao'.split(' '));
function counts(text: string) {
  const words = chatPlain(text).match(/[a-z0-9]+/g) ?? [];
  const terms = words.filter(word => !stop.has(word));
  const bigrams = words.slice(0, -1).flatMap((word, i) =>
    stop.has(word) && stop.has(words[i + 1]) ? [] : [`${word} ${words[i + 1]}`]);
  const result = new Map<string, number>();
  for (const term of [...terms, ...bigrams]) result.set(term, (result.get(term) ?? 0) + 1);
  return result;
}

const documents = corpus.map(entry => counts(entry.question));
const frequencies = new Map<string, number>();
for (const document of documents) {
  for (const term of document.keys()) frequencies.set(term, (frequencies.get(term) ?? 0) + 1);
}
function vector(terms: Map<string, number>) {
  const weighted = new Map<string, number>();
  let lengthSquared = 0;
  for (const [term, frequency] of terms) {
    const idf = 1 + Math.log((1 + corpus.length) / (1 + (frequencies.get(term) ?? 0)));
    const weight = (1 + Math.log(frequency)) * idf;
    weighted.set(term, weight);
    lengthSquared += weight ** 2;
  }
  const norm = Math.sqrt(lengthSquared);
  if (norm) for (const [term, weight] of weighted) weighted.set(term, weight / norm);
  return weighted;
}
const indexed = documents.map(vector);

function rankedFaq(question: string) {
  const query = vector(counts(question.slice(0, 2000)));
  return corpus.map((entry, i) => {
    let cosine = 0;
    for (const [term, weight] of indexed[i]) cosine += weight * (query.get(term) ?? 0);
    return { entry, cosine: Math.min(1, cosine) };
  }).sort((a, b) => b.cosine - a.cosine);
}

export const faqDomainSimilarity = (question: string) => rankedFaq(question)[0]?.cosine ?? 0;

function matchesIntent(entry: FaqEntry, intent: DialogueIntent) {
  return intent === 'app_help' ? entry.domain === 'app' : intent === 'agronomy' ? entry.domain === 'soil' : true;
}

/** Select evidence only from an eligible band. The band comes from the scoped calculation. */
export function tfidfRuleGate(question: string, band: FaqBand | null = null) {
  const ranked = rankedFaq(question);
  const maxCosine = ranked[0]?.cosine ?? 0;
  if (maxCosine < MIN_CHAT_DOMAIN_COSINE) return { allowed: false, maxCosine, intent: null, band, top: [] } as const;
  const intent = classifyDialogueIntent(question);
  const eligible = ranked.filter(({ entry, cosine }) =>
    cosine >= MIN_CHAT_DOMAIN_COSINE && (!entry.band || entry.band === band));
  // Cosine orders the documents. NB resolves ties and marks the intent for prompt routing.
  const top = eligible.sort((a, b) =>
    b.cosine - a.cosine || Number(matchesIntent(b.entry, intent)) - Number(matchesIntent(a.entry, intent))
  ).slice(0, 3);
  return { allowed: true, maxCosine, intent, band, top } as const;
}

export function faqBandFromCrs(crs: number | null | undefined): FaqBand | null {
  if (crs == null || !Number.isFinite(crs) || crs < 0 || crs > 100) return null;
  if (crs < 25) return 'low';
  if (crs < 50) return 'medium';
  if (crs < 75) return 'high';
  return 'very_high';
}
