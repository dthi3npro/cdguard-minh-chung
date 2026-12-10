import rules from './alertRules.json';
import registry from './sources.json';
import type { AlertConfig, AlertSource, AlertRule } from './types';
export const ALERT_CONFIG = rules as AlertConfig;
export const ALERT_SOURCES = registry as AlertSource[];
export const sourcesReady = (ids: string[], sources = ALERT_SOURCES) => ids.length > 0 && ids.every(id => sources.some(s => s.id === id && s.reviewed));
export function ruleReady(rule: AlertRule, sources = ALERT_SOURCES) {
  return rule.enabled && sourcesReady(rule.sourceIds, sources) && Object.values(rule.params).every(v => typeof v === 'number' && Number.isFinite(v));
}
