import soilRecords from './agronomySoilKnowledge.json';
import durianCareRecords from './durianCareKnowledge.json';
import { LEAF_DISEASES, type CropId } from './leafDiseaseCatalog';

export interface AgronomyKnowledgeRecord {
  id: string;
  crops: CropId[];
  kind: 'soil' | 'disease' | 'general';
  title: string;
  keywords: string[];
  summary: string;
  actions: string[];
  neededData: string[];
  sources: { title: string; url: string }[];
}
export const AGRONOMY_KNOWLEDGE: AgronomyKnowledgeRecord[] = [
  ...soilRecords as AgronomyKnowledgeRecord[],
  ...durianCareRecords as AgronomyKnowledgeRecord[],
  ...LEAF_DISEASES.filter(info => info.id !== 'Leaf_Healthy' && !info.id.endsWith('_healthy')).map(info => ({
    id: `leaf_${info.id}`, crops: [info.crop!], kind: 'disease' as const, title: info.name,
    keywords: [info.name, info.signs, info.id.replace(/_/g, ' ')], summary: info.signs,
    actions: info.actions, neededData: [info.checkNext], sources: [{ title: info.sourceName, url: info.sourceUrl }],
  })),
];
