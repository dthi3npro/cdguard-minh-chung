"""Render requested mathematical figures from model-data.json exported by app code."""
from pathlib import Path
import json, csv, zipfile, re, xml.etree.ElementTree as ET
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import numpy as np
from matplotlib.patches import Rectangle

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'slide-assets'
DATA=json.loads((OUT/'model-data.json').read_text(encoding='utf-8'))
for d in ['cong-thuc','bieu-do','app']: (OUT/d).mkdir(exist_ok=True)
plt.rcParams.update({'font.family':'DejaVu Sans','font.size':16,'axes.labelsize':17,'axes.titlesize':22,'axes.titleweight':'bold','text.color':'#123d2c','axes.labelcolor':'#123d2c','axes.edgecolor':'#94a99e','xtick.color':'#345849','ytick.color':'#345849','mathtext.fontset':'stix','savefig.dpi':300})
GREEN='#166534'; ORANGE='#c2410c'
VERSION=DATA['model']['version']
FOOT='Nghiên cứu trên nền đất hiệu chỉnh · Chưa kiểm định độc lập hoặc ngoài vườn'

formulas=[
 ('01-ph-phoi-hop',r'$pH_{used}=w_1pH_{measured}+w_2pH_{lime}+w_3\times4.445$'),
 ('02-trong-so',r'$w_1=0,\quad w_2=1,\quad w_3=0$'),
 ('03-ph-tu-voi',r'$pH_{used}=4.442240+0.787272\,\ln\!\left(1+\frac{L}{0.015}\right)$'),
 ('04-crs',r'$CRS_{raw}=155.051352-17.904594\,pH_{used}$'),
 ('05-cd-suy-nguoc',r'$C_{pred}=C_{ref}\,10^{\,(CRS_{raw}-50)/50}$'),
 ('06-crs-rut-gon-giai-thich',r'$CRS(L)\approx75.514845-14.095794\,\ln\!\left(1+\frac{L}{0.015}\right)$'),
 ('07-cd-tu-ph',r'$C_{pred}=C_{ref}\,10^{\,2.10102704-0.35809188\,pH_{used}}$'),
]
for name,formula in formulas:
 fig=plt.figure(figsize=(14,2.0));fig.text(.5,.5,formula,ha='center',va='center',fontsize=36,color=GREEN)
 fig.savefig(OUT/'cong-thuc'/f'{name}.png',transparent=True,bbox_inches='tight',pad_inches=.22);plt.close(fig)
fig=plt.figure(figsize=(12,1.4));fig.text(.5,.68,'L: g CaCO₃ / 20 g đất khô',ha='center',fontsize=23);fig.text(.5,.22,'C_ref = 1 theo thang số Cd báo cáo · Chờ xác nhận đơn vị',ha='center',fontsize=20);fig.savefig(OUT/'cong-thuc'/'08-don-vi.png',transparent=True,bbox_inches='tight',pad_inches=.2);plt.close(fig)

def chart(title,xlabel,ylabel):
 fig,ax=plt.subplots(figsize=(12,7));fig.subplots_adjust(left=.12,right=.97,top=.86,bottom=.20)
 ax.set_title(title,pad=20);ax.set_xlabel(xlabel,labelpad=10);ax.set_ylabel(ylabel,labelpad=10)
 ax.spines[['top','right']].set_visible(False);ax.grid(alpha=.18);ax.set_axisbelow(True)
 fig.text(.12,.055,FOOT,fontsize=12);fig.text(.12,.02,VERSION,fontsize=10,color='#64748b')
 return fig,ax
def finish(fig,ax,name):
 ax.legend(frameon=False,fontsize=13);fig.savefig(OUT/'bieu-do'/f'{name}.png');plt.close(fig)

curve=DATA['phCurve'];x=np.array([r['x'] for r in curve]);y=np.array([r['y'] for r in curve])
fig,ax=chart('CRS theo pH đưa vào mô hình','pH_used (pH)','CRS nội bộ (không có đơn vị)')
ax.plot(x,y,color=GREEN,lw=3,label='Hàm CRS');ax.axvspan(DATA['model']['phMin'],DATA['model']['phMax'],color='#dcfce7',alpha=.7,label='Miền pH đo hiệu chỉnh');ax.axhline(0,color='#64748b',lw=1,ls='--');ax.set_xlim(3,9)
finish(fig,ax,'01-crs-theo-ph')
L=np.array([r['L'] for r in DATA['limeCurve']]);ph=np.array([r['ph'] for r in DATA['limeCurve']]);crs=np.array([r['crs'] for r in DATA['limeCurve']]);s=DATA['samples']
fig,ax=chart('pH dự đoán theo lượng vôi','L (g CaCO₃ / 20 g đất khô)','pH (pH)')
ax.plot(L,ph,color=GREEN,lw=3,label='Đường mô hình pH_lime');ax.scatter([r['L'] for r in s],[r['phMeasured'] for r in s],color=ORANGE,s=65,zorder=4,label='pH đo · 8 nhóm hiệu chỉnh');ax.axhline(DATA['model']['phMax'],color='#64748b',ls='--',label='pH đo lớn nhất 7,565');ax.annotate('L = 0,96: pH ≈ 7,729\nNgoại suy pH',xy=(.96,ph[-1]),xytext=(.55,6.15),fontsize=13,arrowprops={'arrowstyle':'->','color':GREEN});ax.set_xlim(-.01,1)
finish(fig,ax,'02-ph-theo-voi')
fig,ax=chart('CRS mô phỏng theo vôi · trọng số (0, 1, 0)','L (g CaCO₃ / 20 g đất khô)','CRS nội bộ (không có đơn vị)')
ax.plot(L,crs,color=GREEN,lw=3,label='Mô hình tính từ pH_lime, giữ CRS_raw');ax.set_xlim(0,.96)
finish(fig,ax,'03-crs-theo-voi')
fig,ax=chart('Cd dự đoán và Cd đo trên 8 nhóm hiệu chỉnh','L (g CaCO₃ / 20 g đất khô)','Cd (theo thang số báo cáo)')
cd=DATA['model']['cRef']*10**((crs-50)/50)
ax.plot(L,cd,color=GREEN,lw=3,label='Đường mô hình suy ngược');ax.scatter([r['L'] for r in s],[r['cMeasured'] for r in s],color=ORANGE,s=70,zorder=4,label='Cd đo · mẫu đã dùng hiệu chỉnh');ax.set_xlim(-.01,1)
fig.text(.60,.58,f"RMSE = {DATA['fit']['rmse']:.4f}\nMAPE = {DATA['fit']['mape']:.2f}%\n8 nhóm, chưa kiểm định độc lập",fontsize=14,color=GREEN)
finish(fig,ax,'04-cd-du-doan-doi-chieu-8-mau')
fig,ax=chart('Đối chiếu Cd suy ngược với Cd đo','Cd đo (theo thang số báo cáo)','Cd dự đoán (theo thang số báo cáo)')
ax.plot([0,4.4],[0,4.4],ls='--',color='#64748b',label='Đường đối chiếu y = x');ax.scatter([r['cMeasured'] for r in s],[r['cPred'] for r in s],color=GREEN,s=75,label='8 nhóm hiệu chỉnh');ax.set_aspect('equal');finish(fig,ax,'05-cd-doi-chieu-do-va-du-doan')
fig,ax=plt.subplots(figsize=(14,3.5));fig.subplots_adjust(left=.06,right=.97,top=.78,bottom=.35)
colors=['#15803d','#eab308','#ea580c','#dc2626'];labels=['Chỉ số thấp','Chỉ số vừa','Chỉ số cao','Chỉ số rất cao']
for i,(c,label) in enumerate(zip(colors,labels)):
 ax.add_patch(Rectangle((25*i,0),25,1,facecolor=c));ax.text(25*i+12.5,.5,label,ha='center',va='center',color='#123d2c' if i==1 else 'white',fontsize=19,fontweight='bold')
ax.set_xlim(0,100);ax.set_ylim(0,1);ax.set_yticks([]);ax.set_xticks([0,25,50,75,100]);ax.set_xlabel('CRS nội bộ (không có đơn vị)');ax.spines[:].set_visible(False);fig.suptitle('Thang màu CRS minh họa',fontweight='bold',fontsize=23)
fig.text(.5,.10,'Phân mức minh họa, chưa phải ngưỡng an toàn cho cây hoặc quả.',ha='center',fontsize=17)
fig.savefig(OUT/'bieu-do'/'06-thang-mau-crs.png');plt.close(fig)

# Read deck frames without editing the presentation.
deck=Path('C:/Users/duyth/Downloads/KHKT (1).pptx')
if deck.exists():
 ns={'a':'http://schemas.openxmlformats.org/drawingml/2006/main','p':'http://schemas.openxmlformats.org/presentationml/2006/main'}
 with zipfile.ZipFile(deck) as z:
  info=[]
  for index in [11,13,15,17,24,27,28,30]:
   node=ET.fromstring(z.read(f'ppt/slides/slide{index}.xml'))
   shapes=[]
   for shape in node.findall('.//p:sp',ns):
    text=' '.join(t.text or '' for t in shape.findall('.//a:t',ns))
    xf=shape.find('.//a:xfrm',ns)
    shapes.append({'text':text,'frame':ET.tostring(xf,encoding='unicode') if xf is not None else None,'fontSizes':[n.attrib.get('sz') for n in shape.findall('.//a:rPr',ns) if n.attrib.get('sz')]})
   info.append({'slide':index,'shapes':shapes})
  (OUT/'bo-cuc-slide-goc.json').write_text(json.dumps({'source':deck.name,'canvasEMU':[18288000,10287000],'slides':info},ensure_ascii=False,indent=2),encoding='utf-8')
print('Rendered 8 formula/unit images and 6 scientific charts from app model export.')
