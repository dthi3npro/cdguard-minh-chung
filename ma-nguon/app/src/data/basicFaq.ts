import corpus from './faq_corpus.json';
import { tfidfRuleGate } from '../services/tfidfRuleGate';

export interface BasicFaqPair {
  question: string;
  keywords: string[];
  answer: string;
}

export const BASIC_FAQ_PAIRS: BasicFaqPair[] = corpus.map(entry => ({
  question: entry.question,
  keywords: entry.question.toLocaleLowerCase('vi-VN').split(/\s+/),
  answer: entry.answer,
}));

export const BASIC_FAQ_QUESTIONS = BASIC_FAQ_PAIRS.map(pair => pair.question);

export function findBasicFaqAnswer(question: string): string | null {
  return tfidfRuleGate(question).top[0]?.entry.answer ?? null;
}
