import { CARE_TREE_COLORS, GARDEN_TREE_COLORS } from '../config/gardenTreeVisuals';

/** Thang màu cây: sơ đồ vườn tô theo sức khỏe đất; bản đồ CRS tô theo CRS. */
export function GardenTreeLegend({ mode = 'care' }: { mode?: 'care' | 'crs' }) {
  const colors = mode === 'care' ? CARE_TREE_COLORS : GARDEN_TREE_COLORS;
  return <div className="cdg-tree-legend" aria-label="Thang màu cây">
    {Object.entries(colors).map(([key, tone]) => <span key={key}><i aria-hidden="true" style={{ background: tone.color }}/>{tone.label}</span>)}
    <small>{mode === 'care' ? 'Màu theo độ ẩm và EC của lần đo gần nhất. Mức CRS xem ở mục CRS. Chạm cây để xem chi tiết.' : 'CRS (Dự đoán độ linh động Cadimi) tính từ số đo. Chạm cây để xem chi tiết.'}</small>
  </div>;
}
