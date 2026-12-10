"""Read-only XLSX extraction; preserves cached source values and cell addresses."""
from pathlib import Path
import zipfile,xml.etree.ElementTree as E,json,hashlib
source=Path('C:/Users/duyth/Downloads/Tiếng Anh/Số liệu Cd FPT.xlsx')
ns={'s':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
with zipfile.ZipFile(source) as z:
 strings=[''.join(t.text or '' for t in x.findall('.//s:t',ns)) for x in E.fromstring(z.read('xl/sharedStrings.xml'))]
 cells={}
 for c in E.fromstring(z.read('xl/worksheets/sheet1.xml')).findall('.//s:sheetData/s:row/s:c',ns):
  v=c.find('s:v',ns);raw=v.text if v is not None else None
  value=strings[int(raw)] if c.attrib.get('t')=='s' and raw else float(raw) if raw and c.attrib.get('t')!='str' else raw
  f=c.find('s:f',ns)
  cells[c.attrib['r']]={'value':value,'raw':raw,'formula':f.text if f is not None else None}
 groups=[];readings=[]
 for i,row in enumerate(range(4,12)):
  lab=row+22;label=cells[f'A{row}']['value'];group_id=format(label,'.12g') if isinstance(label,(int,float)) else str(label)
  group={'groupId':group_id,'label':label,'phMean':cells[f'D{row}']['value'],
   'phCells':{col:cells[f'{col}{row}'] for col in ['A','B','C','D']},
   'labCells':{f'{col}{lab}':{'heading':cells.get(f'{col}25',{}).get('value'),'cell':cells.get(f'{col}{lab}',{'value':None,'raw':None,'formula':None})} for col in 'ABCDEFGHIJKLM'},
   'cMeasuredReportScale':cells[f'L{lab}']['value']}
  groups.append(group)
  for replicate,col in [('A','B'),('B','C')]:
   code=f'CD{len(readings)+1:02d}'
   readings.append({'code':code,'groupId':group_id,'replicate':replicate,'ph':cells[f'{col}{row}']['value'],'phCell':f'{col}{row}'})
 data={'datasetId':'fpt-cd-experiment-v1','sourceFile':source.name,'sha256':hashlib.sha256(source.read_bytes()).hexdigest(),'sheet':'Sheet1',
  'label':'16 cây đại diện từ dữ liệu thí nghiệm','unitNote':'Giữ nhãn và giá trị từng cột Excel; không tự gán đơn vị cho C_ref hoặc mức vôi.',
  'experimentalGroups':8,'representativeTrees':16,'independentReplicatesConfirmed':False,'groups':groups,'readings':readings}
 assert len(groups)==8 and len(readings)==16 and len({r['code'] for r in readings})==16
 out=Path(__file__).resolve().parents[1]/'src/data/fptExperiment.json'
 out.write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf-8')
 print('Extracted 8 groups / 16 pH readings. Missing dates, EC, moisture and temperature remain absent.')
