import type { SoilTexture } from '../config/soilParams';

export const SOIL_FEEL_PROTOCOL = {
  source: 'https://extension.colostate.edu/resource/estimating-soil-texture-sandy-loamy-or-clayey/',
  groupingSource: 'https://www.fao.org/fishery/static/FAO_Training/FAO_Training/General/x6706e/x6706e06.htm',
  // Original ribbon boundaries are 1 and 2 inches. Keep exact conversions, not new agronomic thresholds.
  shortLimitCm: 2.54,
  longLimitCm: 5.08,
} as const;

export interface SoilFeelAnswers {
  preparation: '' | 'ready' | 'dry' | 'wet';
  ball: '' | 'yes' | 'no' | 'unsure';
  ribbon: '' | 'none' | 'short' | 'medium' | 'long' | 'unsure';
  feel: '' | 'gritty' | 'smooth' | 'balanced' | 'unsure';
}
export const EMPTY_SOIL_FEEL: SoilFeelAnswers = { preparation: '', ball: '', ribbon: '', feel: '' };
export interface SoilFeelSuggestion {
  kind: 'incomplete' | 'retry' | 'suggested';
  texture: SoilTexture | null;
  sourceClass?: string;
  reason: string;
  source: string;
}

/** A field estimate from the sourced decision tree. No pH, address, CRS, doses or percentages inferred. */
export function suggestSoilTextureByFeel(a: SoilFeelAnswers): SoilFeelSuggestion {
  const pending = (kind: 'incomplete' | 'retry', reason: string): SoilFeelSuggestion => ({ kind, texture: null, reason, source: SOIL_FEEL_PROTOCOL.source });
  const result = (texture: SoilTexture, sourceClass: string, reason: string): SoilFeelSuggestion => ({ kind: 'suggested', texture, sourceClass, reason, source: SOIL_FEEL_PROTOCOL.source });
  if (!a.preparation) return pending('incomplete', 'Làm ẩm và nhào mẫu trước, rồi chọn cảm nhận bên dưới.');
  if (a.preparation === 'dry') return pending('retry', 'Mẫu còn khô dễ bị rời, có thể nhầm là đất cát. Thêm nước từng ít một rồi thử lại.');
  if (a.preparation === 'wet') return pending('retry', 'Mẫu nhão quá làm sai cảm giác. Để bớt nước hoặc thêm chút đất cùng mẫu rồi nhào lại.');
  if (!a.ball) return pending('incomplete', 'Chọn khả năng giữ viên của mẫu đã đủ ẩm.');
  if (a.ball === 'unsure') return pending('retry', 'Chưa rõ mẫu có giữ viên không: thử lại hoặc nhờ người có kinh nghiệm đối chiếu.');
  if (a.ball === 'no') {
    if (a.ribbon && a.ribbon !== 'none' && a.ribbon !== 'unsure') return pending('retry', 'Hai quan sát chưa khớp: mẫu không giữ viên nhưng lại tạo dải. Kiểm tra độ ẩm và làm lại cùng một mẫu.');
    return result('sand', 'Sand', 'Mẫu đã đủ ẩm vẫn không giữ được viên khi bóp: phù hợp nhánh cát của bảng đối chiếu.');
  }
  if (!a.ribbon) return pending('incomplete', 'Ép mẫu giữa ngón cái và ngón trỏ, chọn độ dài dải trước khi tự đứt.');
  if (a.ribbon === 'unsure') return pending('retry', 'Chưa đo rõ dải đất: đặt thước bên cạnh và thử lại. Dải gần mốc phân nhóm nên kiểm tra lại trước khi chọn.');
  if (a.ribbon === 'none') return result('loamy_sand', 'Loamy Sand', 'Mẫu giữ viên nhưng không tạo được dải: gợi ý cát pha thịt (Loamy Sand).');
  if (!a.feel) return pending('incomplete', 'Xoa một ít mẫu ướt giữa các ngón tay rồi chọn cảm giác sạn hay mịn.');
  if (a.feel === 'unsure') return pending('retry', 'Chưa rõ cảm giác sạn/mịn. Giữ “Chưa biết” và thử lại; độ dính một mình chưa đủ để gọi là đất sét.');
  const feel = a.feel === 'gritty' ? 'sạn rõ' : a.feel === 'smooth' ? 'mịn rõ' : 'sạn và mịn tương đương';
  if (a.ribbon === 'short') {
    const sourceClass = a.feel === 'gritty' ? 'Sandy Loam' : a.feel === 'smooth' ? 'Silt Loam' : 'Loam';
    return result(a.feel === 'gritty' ? 'sandy_loam' : a.feel === 'smooth' ? 'silt_loam' : 'loam', sourceClass, `Dải ngắn dưới 2,54 cm và ${feel}: theo nhánh ${sourceClass} của bảng đối chiếu.${a.feel==='smooth'?' Vê tay đơn giản chưa tách chắc lớp Thịt thuần (Silt); cần đối chiếu phiếu phân tích.':''}`);
  }
  if (a.ribbon === 'medium') {
    const sourceClass = a.feel === 'gritty' ? 'Sandy Clay Loam' : a.feel === 'smooth' ? 'Silty Clay Loam' : 'Clay Loam';
    return result(a.feel==='gritty'?'sandy_clay_loam':a.feel==='smooth'?'silty_clay_loam':'clay_loam', sourceClass, `Dải từ 2,54 đến dưới 5,08 cm và ${feel}: theo nhánh ${sourceClass}, nhóm đất thịt giàu sét.`);
  }
  const sourceClass = a.feel === 'gritty' ? 'Sandy Clay' : a.feel === 'smooth' ? 'Silty Clay' : 'Clay';
  return result(a.feel==='gritty'?'sandy_clay':a.feel==='smooth'?'silty_clay':'clay', sourceClass, `Dải từ 5,08 cm trở lên và ${feel}: theo nhánh ${sourceClass} của nhóm sét.`);
}
