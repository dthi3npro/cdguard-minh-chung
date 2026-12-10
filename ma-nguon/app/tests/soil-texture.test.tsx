import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SOIL_TEXTURES, LEGACY_SOIL_TEXTURES, SOIL_TEXTURE_VIDEOS, SOIL_BULK_DENSITY, SOIL_TEXTURE_OBSERVATIONS, normalizeSoilTexture, soilTextureLabel } from '../src/config/soilParams';
import { SoilTextureField, SoilTextureGuide, SoilTextureSelect } from '../src/components/SoilTextureField';
import { localStorageService } from '../src/services/localStorageService';
import { DEFAULT_GARDEN } from '../src/services/demoDataService';
import {roomStorageService,type TreeLocation} from '../src/services/roomStorageService';
import {effectiveTreeGarden} from '../src/services/treeCareContext';
import {gardenSoilTextureAfterUpdate} from '../src/config/soilParams';
import {TreeProfileForm} from '../src/components/TreeProfileForm';
import {createGardenBackup,parseGardenBackup} from '../src/services/gardenBackup';
import {suggestSoilTextureByFeel} from '../src/utils/soilTextureByFeel';
const storage = new Map<string, string>();
const customGarden = { ...DEFAULT_GARDEN, id: 'test-custom-soil-garden' };
beforeEach(() => {
  storage.clear();
  Object.assign(globalThis, { localStorage: { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value) }, window: new EventTarget() });
});
test('old gardens stay unknown regardless of soilType; reading does not rewrite storage', () => {
  const saved = JSON.stringify([{ ...customGarden, soilType: 'Đất cát pha', soilTexture: undefined }]);
  storage.set('cdguard_gardens', saved);
  assert.equal(localStorageService.getGardens()[0].soilTexture, 'unknown');
  assert.equal(storage.get('cdguard_gardens'), saved);
});
test('twelve USDA classes plus unknown survive garden save, reopen and backup', () => {
  assert.equal(SOIL_TEXTURES.length,13);
  assert.equal(new Set(SOIL_TEXTURES.map(o=>o.value)).size,13);
  for (const option of [...SOIL_TEXTURES,...LEGACY_SOIL_TEXTURES]) {
    localStorageService.saveGardens([{ ...customGarden, soilTexture: option.value }]);
    assert.equal(localStorageService.getGardens()[0].soilTexture, option.value);
    assert.equal(parseGardenBackup(JSON.stringify(createGardenBackup(localStorageService.getGardens()[0]))).garden.soilTexture,option.value);
    assert.ok(SOIL_TEXTURE_OBSERVATIONS[option.value]);
    assert.equal(SOIL_BULK_DENSITY[option.value].value,null);
    assert.equal(SOIL_BULK_DENSITY[option.value].source,null);
  }
  assert.equal(normalizeSoilTexture('Đất phù sa'), 'unknown');
  assert.equal(normalizeSoilTexture(null), 'unknown');
});
test('texture guide renders four photo steps and Vietnamese source videos without score adjustments', () => {
  const field = renderToStaticMarkup(<SoilTextureField onChange={() => {}} />);
  const guide = renderToStaticMarkup(<SoilTextureGuide />);
  assert.match(field, /Cách xác định sa cấu/);
  assert.match(field, /Chưa xác định sa cấu/);
  assert.equal((field.match(/<option /g) || []).length, 13);
  assert.equal((guide.match(/role="img"/g) || []).length, 4);
  assert.match(guide, /Video thực hành bằng tiếng Việt/);
  assert.ok(SOIL_TEXTURE_VIDEOS.length >= 1);
  assert.match(field, /Bạn đã biết cách xác định sa cấu chưa/);
  assert.ok(SOIL_TEXTURE_VIDEOS.every(video => video.sourceUrl.startsWith('https://www.youtube.com/') && video.title.includes('tiếng Việt')));
  assert.match(guide, /Ảnh minh họa do AI tạo/);
});

test('all classes render selected with a label; legacy groups are retained only when selected',()=>{
 for(const option of [...SOIL_TEXTURES,...LEGACY_SOIL_TEXTURES]){
  const html=renderToStaticMarkup(<SoilTextureField value={option.value} onChange={()=>{}}/>);
  assert.ok(html.includes(`value="${option.value}" selected=""`),option.value);
  assert.ok(html.includes(soilTextureLabel(option.value)));
  assert.equal((html.match(/<option /g)||[]).length,LEGACY_SOIL_TEXTURES.some(o=>o.value===option.value)?14:13);
 }
});

test('selector change handler passes each chosen class through to garden storage',()=>{
 const select=SoilTextureSelect({value:'unknown',onChange:soilTexture=>localStorageService.saveGardens([{...customGarden,soilTexture}])});
 for(const option of SOIL_TEXTURES){
  select.props.onChange({target:{value:option.value}});
  assert.equal(localStorageService.getGardens()[0].soilTexture,option.value);
 }
 select.props.onChange({target:{value:'invalid-texture'}});
 assert.equal(localStorageService.getGardens()[0].soilTexture,'unknown');
});

test('all trees use shared garden soil and lime, including old per-tree overrides',()=>{
 const tree:TreeLocation={id:'texture-tree',gardenId:DEFAULT_GARDEN.id,spotNumber:1,name:'Cây kiểm thử',variety:'Ri6',treeAge:4,height:2,canopyWidth:3,soilTexture:'clay',liming:{applied:false}};
 for(const option of SOIL_TEXTURES){
  const garden={...DEFAULT_GARDEN,soilTexture:option.value,limingHistory:{status:'applied' as const,amount:42,unit:'kg' as const}};
  assert.equal(effectiveTreeGarden(garden,tree).soilTexture,option.value);
  assert.equal(effectiveTreeGarden(garden,tree).limingHistory?.amount,42);
  assert.equal(effectiveTreeGarden({...garden,limingHistory:{...garden.limingHistory,amount:55}},tree).limingHistory?.amount,55);
 }
 const html=renderToStaticMarkup(<TreeProfileForm garden={DEFAULT_GARDEN} tree={tree} onClose={()=>{}} onSaved={()=>{}}/>);
 assert.doesNotMatch(html,/Sa cấu đất tại gốc|Ngày bón gần nhất|name="limeType"|name="amount"/);
});

test('known garden texture stays fixed; unknown may be completed once in garden profile',()=>{
 assert.equal(gardenSoilTextureAfterUpdate('unknown','silt'),'silt');
 assert.equal(gardenSoilTextureAfterUpdate('silt','clay'),'silt');
 assert.equal(gardenSoilTextureAfterUpdate('clay','unknown'),'clay');
 const html=renderToStaticMarkup(<SoilTextureField fixed value="silt" onChange={()=>{throw new Error('locked');}}/>);
 assert.doesNotMatch(html,/<select|<option/);
 assert.match(html,/cố định cho toàn vườn/);
});

test('feel worksheet returns eleven distinct classes and does not invent a silt decision',()=>{
 const base={preparation:'ready',ball:'yes'} as const;
 assert.equal(suggestSoilTextureByFeel({...base,ball:'no',ribbon:'',feel:''}).texture,'sand');
 assert.equal(suggestSoilTextureByFeel({...base,ribbon:'none',feel:''}).texture,'loamy_sand');
 const rows=[['short','sandy_loam','silt_loam','loam'],['medium','sandy_clay_loam','silty_clay_loam','clay_loam'],['long','sandy_clay','silty_clay','clay']] as const;
 for(const [ribbon,...expected] of rows)for(const [index,feel] of (['gritty','smooth','balanced'] as const).entries())assert.equal(suggestSoilTextureByFeel({...base,ribbon,feel}).texture,expected[index]);
 assert.equal(suggestSoilTextureByFeel({...base,preparation:'dry',ribbon:'long',feel:'smooth'}).texture,null);
 assert.equal(suggestSoilTextureByFeel({...base,ribbon:'short',feel:'unsure'}).texture,null);
});
