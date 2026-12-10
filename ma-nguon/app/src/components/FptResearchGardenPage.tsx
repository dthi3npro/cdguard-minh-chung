/** @deprecated Archived presentation mapping only. Not field observations; never mount in the normal app. */
import React from 'react';
import {GardenStudyPanel} from './GardenStudyPanel';
import {PHI_YEN_GARDEN_ID} from '../data/phiYenReadings';
import {TUAN_TUONG_GARDEN_ID} from '../services/gardenStudy';
/** Legacy presentation URL now leads to the two attributed gardens, without another synthetic garden. */
export function FptResearchGardenPage(){return <main className="space-y-4 bg-[#f5f7f5] p-4 text-emerald-950"><h1 className="text-2xl font-extrabold">Phi Yến &amp; Tuấn Tường</h1><p>Mỗi vườn 8 mức vôi thí nghiệm; giữ nguồn A/B và phân biệt số đo ngoài vườn.</p>{[[PHI_YEN_GARDEN_ID,'Phi Yến'],[TUAN_TUONG_GARDEN_ID,'Tuấn Tường']].map(([id,name])=><section key={id} className="space-y-3"><a className="cdg-primary-button block text-center" href={`/?garden=${id}&workspace=crs`}>Mở vườn {name}</a><GardenStudyPanel gardenId={id}/></section>)}</main>;}
