export interface MonitoringNote {
  id: string; metric: 'ec' | 'moisture'; direction: 'above' | 'below';
  threshold: number | null; text: string; source: string | null; enabled: boolean;
}
// No threshold or advice is displayed until it has a reviewed source.
export const MONITORING_NOTES: MonitoringNote[] = [
  { id: 'ec-high', metric: 'ec', direction: 'above', threshold: null, text: '', source: null, enabled: false },
  { id: 'moisture-low', metric: 'moisture', direction: 'below', threshold: null, text: '', source: null, enabled: false },
  { id: 'moisture-high', metric: 'moisture', direction: 'above', threshold: null, text: '', source: null, enabled: false },
];
