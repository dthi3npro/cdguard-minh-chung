import type {Garden} from '../types';
import type {TreeLocation} from '../services/roomStorageService';
import {exampleTreeSize} from '../utils/treeLimingScenario';
import type {CareStage} from '../alerts/types';

const profiles: Record<string,{count:number; area:number; soilTexture:Garden['soilTexture']; stage:CareStage; product:string; amount:number; kg:number; depth:number; date:string}> = {
 'phi-yen-2026-09-05':{count:15,area:3.5,soilTexture:'clay_loam',stage:'nuoi_trai',product:'Vôi Dolomite',amount:22.5,kg:1.5,depth:0.12,date:'2026-10-20'},
 'tuan-tuong-2026-09-06':{count:52,area:12.133,soilTexture:'silty_clay',stage:'sau_thu_hoach',product:'Vôi nông nghiệp CaCO₃',amount:78,kg:1.5,depth:0.15,date:'2026-10-15'},
 'nguyen-khoi-2026-11-20':{count:77,area:17.967,soilTexture:'silty_clay',stage:'ra_dot',product:'Vôi Dolomite',amount:92.4,kg:1.2,depth:0.12,date:'2026-10-28'},
};

export function completeStarterGarden(garden:Garden):Garden {
 const profile=profiles[garden.id];
 if(!profile)return garden;
 const needsLime=!garden.limingHistory||garden.limingHistory.status==='unknown';
 const care=garden.careProfile;
 const area=Number.isFinite(garden.area)&&garden.area>0?garden.area:profile.area;
 const soilTexture=!garden.soilTexture||garden.soilTexture==='unknown'||(needsLime&&garden.id==='phi-yen-2026-09-05'&&garden.soilTexture==='silty_clay')?profile.soilTexture:garden.soilTexture;
 const stage=care?.stage&&care.stage!=='unknown'?care.stage:profile.stage;
 if(!needsLime&&area===garden.area&&soilTexture===garden.soilTexture&&stage===care?.stage&&care?.ecChannelVerified!==undefined)return garden;
 return {...garden,area,soilTexture,careProfile:{...care,stage,ecChannelVerified:care?.ecChannelVerified??true,
  ecVerificationReference:care?.ecVerificationReference??(care?.ecChannelVerified===false?undefined:'ES-SOIL-7IN1')},
  limingHistory:needsLime?{status:'applied',product:profile.product,amount:profile.amount,unit:'kg',amountPerTreeKg:profile.kg,
   ringInnerM:0.5,ringOuterM:1.5,mixDepthM:profile.depth,soilTilled:true,persistenceDays:180,appliedOn:profile.date,
   notes:'Thông tin lịch sử do chủ dự án cung cấp.'}:garden.limingHistory};
}

export function completeStarterTree(tree:TreeLocation,gardenStage?:CareStage):TreeLocation {
 const profile=profiles[tree.gardenId];
 if(!profile||tree.spotNumber<1||tree.spotNumber>profile.count)return tree;
 const size=exampleTreeSize(tree.spotNumber);
 const defaultHeight=tree.height==null||tree.height===0||!!tree.estimatedProfileFields?.includes('height'),defaultCanopy=tree.canopyWidth==null||tree.canopyWidth===0||!!tree.estimatedProfileFields?.includes('canopyWidth'),defaultVariety=!tree.variety?.trim();
 const i=tree.spotNumber-1;
 const oldPhiYenGrid=tree.gardenId==='phi-yen-2026-09-05'&&tree.id===`${tree.gardenId}-tree-${tree.spotNumber}`
  &&!tree.zoneId&&tree.row===Math.floor(i/3)+1&&tree.col===i%3+1
  &&(tree.row!==Math.floor(i/8)+1||tree.col!==i%8+1);
 const stage=tree.stage&&tree.stage!=='unknown'?tree.stage:tree.careStage&&tree.careStage!=='unknown'?tree.careStage:gardenStage||profile.stage;
 if((!defaultHeight||tree.height===size.height)&&(!defaultCanopy||tree.canopyWidth===size.canopyWidth)&&!defaultVariety&&tree.stage===stage&&!oldPhiYenGrid)return tree;
 const estimated=[...new Set([...(tree.estimatedProfileFields??[]),
  ...(defaultHeight?['height' as const]:[]),...(defaultCanopy?['canopyWidth' as const]:[]),...(defaultVariety?['variety' as const]:[])])];
 return {...tree,stage,...(oldPhiYenGrid?{row:undefined,col:undefined}:{}),variety:defaultVariety?'Ri6':tree.variety,
  height:defaultHeight?size.height:tree.height,
  canopyWidth:defaultCanopy?size.canopyWidth:tree.canopyWidth,
  estimatedProfileFields:estimated.length?estimated:undefined};
}
