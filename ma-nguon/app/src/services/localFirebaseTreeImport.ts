import groups from '../data/localFirebaseNov20.json';
import { roomStorageService, type DetailedMeasurement, type TreeLocation } from './roomStorageService';
import { evaluateReadingQuality } from '../utils/crsCalculator';
import type { CornerIndex, Garden } from '../types';
import {completeStarterTree} from '../data/starterOrchardProfiles';
import {placeUnlocatedTrees} from './gardenLayout';

const clock = new Intl.DateTimeFormat('vi-VN', {timeZone:'Asia/Ho_Chi_Minh', hour:'2-digit', minute:'2-digit', hour12:false});
export const localFirebaseHistoryTimestamps = groups.flatMap(group=>group.map(packet=>packet.ts));

export function seedLocalFirebaseTrees(gardenId: string, group: number, garden:Partial<Garden>={}) {
  const count = [52, 15, 77][group];
  if (!count) return;
  for (const key of ['room_tree_locations','room_measurements']) {
    if (!Array.isArray(JSON.parse(localStorage.getItem(key) || '[]'))) {
      throw new Error('Dữ liệu hiện tại không đọc được. Chưa ghi đè hồ sơ.');
    }
  }
  const trees = roomStorageService.getTreeLocations();
  const existing = trees.filter(tree => tree.gardenId === gardenId);
  const byNumber = new Map<number, TreeLocation>();
  for (const tree of existing) {
    if (byNumber.has(tree.spotNumber)) throw new Error('Có số cây bị trùng trong hồ sơ vườn.');
    byNumber.set(tree.spotNumber, tree);
  }
  const additions: TreeLocation[] = [];
  for (let number = 1; number <= count; number++) {
    if (byNumber.has(number)) continue;
    const label = String(number).padStart(2,'0');
    const tree = {id: gardenId + '-firebase-tree-' + label, gardenId, spotNumber:number, name:'Cây ' + label, variety:''};
    additions.push(tree);
    byNumber.set(number, tree);
  }
  const placed=placeUnlocatedTrees(garden,[...existing,...additions].map(tree=>completeStarterTree(tree,garden.careProfile?.stage)));
  if (additions.length||placed.some((tree,i)=>tree!==existing[i])) {
    roomStorageService.saveTreeLocations([...trees.filter(tree=>tree.gardenId!==gardenId),...placed]);
    const savedIds = new Set(roomStorageService.getTreeLocations(gardenId).map(tree=>tree.id));
    if (additions.some(tree=>!savedIds.has(tree.id))) throw new Error('Chưa lưu được hồ sơ cây.');
  }
  const packets = groups[group];
  const samplesPerTree = 4;
  const samplesPerRound = count * samplesPerTree;
  if ((group===2 && packets.length!==samplesPerRound)
    || packets.some((packet,i)=>i>0 && packet.ts<=packets[i-1].ts)) {
    throw new Error('Số mẫu hoặc thứ tự giờ đo không khớp các nhóm 4 mẫu.');
  }
  const stored = roomStorageService.getStoredMeasurements();
  const existingById = new Map(stored.map(row=>[row.id,row]));
  const changes = new Map<string,DetailedMeasurement>();
  for (const [index,packet] of packets.entries()) {
    const treeNumber = Math.floor((index % samplesPerRound)/samplesPerTree)+1;
    const tree = byNumber.get(treeNumber)!;
    const round = Math.floor(index/samplesPerRound)+1;
    const corner = (index % samplesPerTree + 1) as CornerIndex;
    const record = historyMeasurement(gardenId, packet, tree,
      `Lượt ${round} · mỗi 4 số đo liên tiếp gán một cây theo thứ tự Cây 01–${count}.`, corner);
    const previous = existingById.get(record.id);
    if (!previous) changes.set(record.id,record);
    else if (previous.gardenId===gardenId
      && (previous.spotId!==record.spotId || previous.notes!==record.notes || previous.corner==null)) {
      changes.set(record.id,{...previous,spotId:record.spotId,locationName:record.locationName,notes:record.notes,corner:previous.corner??corner});
    }
  }
  if (changes.size) {
    const added = [...changes.values()].filter(row=>!existingById.has(row.id));
    roomStorageService.saveMeasurements([...added,...stored.map(row=>changes.get(row.id) ?? row)]);
  }
}

export function unassignedFirebaseGardenReadings(gardenId: string, group: number): DetailedMeasurement[] {
  if (group !== 0 && group !== 1) return [];
  return groups[group].map(packet => historyMeasurement(gardenId, packet));
}

function historyMeasurement(gardenId: string, packet: (typeof groups)[number][number], tree?: TreeLocation, assignment?: string, corner?: CornerIndex): DetailedMeasurement {
  const {ph,ec,moisture,temp,n,p,k} = packet.values;
  const reading = {ph,ec:ec/1000,moisture};
  return {
    ...reading, id: 'firebase-history-' + packet.id, gardenId,
    spotId:tree?.id ?? '', locationName:tree?.name ?? 'Số đo vườn · chưa gán cây', timestamp:packet.ts, corner,
    dayStr:'2026-11-20',timeStr:clock.format(packet.ts),sessionName:'Chiều',deviceId:'esp32-01',
    temperature:temp,n,p,k,nutrientSources:{n:'sensor',p:'sensor',k:'sensor'},
    qualityFlags:evaluateReadingQuality(reading).qualityFlags,crs:null,syncedToCloud:false,simulated:false,
    notes:tree ? `Firebase ngày 20/11/2026. ${assignment} Góc mặc định theo thứ tự 4 mẫu.`
      : 'Firebase ngày 20/11/2026. Số đo cấp vườn, chưa gán cây hoặc góc.',
  };
}
