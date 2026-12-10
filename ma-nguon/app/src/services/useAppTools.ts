import { useEffect } from 'react';
import type { Garden } from '../types';
import { roomStorageService } from './roomStorageService';

interface ModelContext {
  registerTool(tool: { name: string; title: string; description: string; inputSchema: object; annotations: object; execute: (input: unknown) => unknown }, options: { signal: AbortSignal }): void | Promise<void>;
}

export function useAppTools(garden: Garden, enabled: boolean, openTree: (id: string) => void) {
  useEffect(() => {
    const context = (document as Document & { modelContext?: ModelContext }).modelContext;
    if (!enabled || !context?.registerTool) return;
    const lifecycle = new AbortController();
    const tools = [
      { name: 'read_current_garden', title: 'Đọc hồ sơ vườn đang mở', description: 'Đọc tên vườn và danh sách cây đang mở trên thiết bị này.', inputSchema: { type: 'object', properties: {}, additionalProperties: false }, annotations: { readOnlyHint: true, untrustedContentHint: true }, execute: (input: unknown) => {
        if (!input || typeof input !== 'object' || Object.keys(input).length) throw new Error('Không nhận tham số.');
        return { gardenId: garden.id, name: garden.name, crop: garden.crop, trees: roomStorageService.getTreeLocations(garden.id).map(tree => ({ id: tree.id, name: tree.name })) };
      } },
      { name: 'open_tree_profile', title: 'Mở hồ sơ cây', description: 'Mở hồ sơ của một cây đã tồn tại trong vườn hiện tại; không đo hoặc lưu số đo.', inputSchema: { type: 'object', properties: { treeId: { type: 'string' } }, required: ['treeId'], additionalProperties: false }, annotations: { readOnlyHint: false, untrustedContentHint: false }, execute: async (input: unknown) => {
        const value = input as { treeId?: unknown };
        if (!value || typeof value !== 'object' || Object.keys(value).some(key => key !== 'treeId') || typeof value.treeId !== 'string' || !roomStorageService.getTreeLocations(garden.id).some(tree => tree.id === value.treeId)) throw new Error('Cây không thuộc vườn đang mở.');
        openTree(value.treeId);
        await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
        return { opened: true, gardenId: garden.id, treeId: value.treeId };
      } }
    ];
    tools.forEach(tool => { try { void Promise.resolve(context.registerTool(tool, { signal: lifecycle.signal })).catch(() => {}); } catch { /* Unsupported optional API. */ } });
    return () => lifecycle.abort();
  }, [garden.id, garden.name, garden.crop, enabled, openTree]);
}
