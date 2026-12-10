import model from '../data/dialogueIntentModel.json';

export type DialogueIntent = 'greeting' | 'thanks' | 'identity' | 'evidence' | 'explain' | 'next_steps' | 'app_help' | 'agronomy' | 'out_of_scope' | 'unclear';

const termIndexes = new Map(model.terms.map((term, index) => [term, index]));

function tokens(text: string): string[] {
  return text.toLowerCase().replace(/đ/g, 'd').normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').match(/[a-z0-9]+/g) || [];
}

const domainWords = new Set([
  'vuon', 'cay', 'dat', 'ph', 'ec', 'crs', 'cadmium', 'benh', 'sau',
  'lua', 'xoai', 'cam', 'chuoi', 'dua', 'tuoi', 'phan', 're',
  'thiet', 'firebase', 'app', 'bieu', 'guard',
]);

/** Multinomial Naive Bayes trained on short Vietnamese conversation examples. */
export function classifyDialogueIntent(question: string): DialogueIntent {
  const words = tokens(question.slice(0, 300));
  const grams = new Set([...words, ...words.slice(0, -1).map((word, index) => `${word} ${words[index + 1]}`)]);
  const present = [...grams].map(gram => termIndexes.get(gram)).filter((index): index is number => index !== undefined);
  if (!present.length) return 'unclear';
  const scores = model.classes.map((label, classIndex) => ({
    label: label as DialogueIntent,
    score: model.classLogPrior[classIndex] + present.reduce((sum, index) => sum + model.featureLogProb[classIndex][index], 0),
  })).sort((a, b) => b.score - a.score);
  const winner = scores[0].label;
  const knownWords = words.filter(word => termIndexes.has(word)).length;
  const hasDomainCue = words.some(word => domainWords.has(word));
  if (knownWords < Math.ceil(words.length * 0.35) && !hasDomainCue) return 'unclear';
  if (scores[0].score - scores[1].score < 0.15 && !hasDomainCue) return 'unclear';
  if ((winner === 'greeting' || winner === 'thanks') && words.length > 5) return hasDomainCue ? 'agronomy' : 'unclear';
  if (winner === 'out_of_scope' && hasDomainCue) return 'unclear';
  return winner;
}
