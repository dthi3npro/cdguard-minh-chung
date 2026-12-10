import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';

const [input, output] = process.argv.slice(2).map(p => path.resolve(p));
assert.ok(input && output && input !== output, 'Provide separate input and output directories');
const read = name => JSON.parse(fs.readFileSync(path.join(input, name), 'utf8'));
const lines = (dir, name) => fs.readFileSync(path.join(dir, name), 'utf8').trim().split(/\r?\n/).map(JSON.parse);
const splits = ['train', 'validation', 'holdout'];
const sourceFile = 'chatbot_eval_suite.jsonl';
const rows = lines(input, sourceFile);
const seedSft = Object.fromEntries(splits.map(split => [split, lines(input, `chatbot_${split}.jsonl`)]));
const sourceIds = new Set(read('sources_manifest.json').sources.map(source => source.sourceId));
const protocols = new Map(read('protocols_kb.json').protocols.map(protocol => [protocol.protocolId, protocol]));
const control = read('control_tree_profiles_12.json');
for (const name of fs.readdirSync(input).filter(name=>name.endsWith('.json'))) read(name);
const ajv = new Ajv2020({strict: false, validateFormats: false, allErrors: true});
const validContext = ajv.compile(read('chatbot_context_schema.json'));
const validPlan = ajv.compile(read('protocols_schema.json'));
const number = (x, digits) => x.toFixed(digits).replace('.', ',');
const rawCrs = ph => typeof ph === 'number' && ph > 4.04972 ? 100 * ((ph - 4.04972) / 0.39528) ** (-1.04905) : null;
const band = raw => raw === null ? 'Chưa tính' : raw > 100 ? 'Ngoài thang mô hình' : raw < 25 ? 'Chỉ số thấp' : raw < 50 ? 'Chỉ số vừa' : raw < 75 ? 'Chỉ số cao' : 'Chỉ số rất cao';

function normalizeTree(tree) {
 const ph = tree.measurement?.ph;
 const raw = rawCrs(ph);
 const prediction = tree.modelPrediction;
 if (prediction) Object.assign(prediction, {
  modelVersion: 'cd-ph-power-v3-20261026', calibrationDomainPh: [4.445, 7.565],
  crsRaw: raw, crsDisplay: raw === null ? null : Math.min(100, Math.max(0, raw)),
  cdPredUgKg: raw === null ? null : raw * 4.15625 / 100, cdUnit: 'µg/kg',
  band: band(raw), status: ph == null ? 'missing' : raw === null || raw > 100 || ph < 4.445 || ph > 7.565 ? 'outside' : 'research',
 });
 const history = tree.comparableHistory;
 if (history) {
  history.previousCrs = history.comparable ? rawCrs(history.previousPh) : null;
  history.deltaPh = history.comparable && typeof ph === 'number' && typeof history.previousPh === 'number' ? ph - history.previousPh : null;
  history.deltaCrs = history.previousCrs !== null && raw !== null ? raw - history.previousCrs : null;
 }
}

function facts(context) {
 const {treeId, corner, measurement, modelPrediction} = context.treeContext;
 const result = [`[Hồ sơ đang chọn: ${treeId}]`];
 if (measurement?.ph != null) result.push(`pH ${String(measurement.ph).replace('.', ',')}${corner ? ` tại góc ${corner}` : ''}.`);
 if (modelPrediction?.status === 'research' && modelPrediction.crsDisplay != null && !measurement?.qualityFlags.length) {
  result.push(`CRS ${number(modelPrediction.crsDisplay, 2)}/100, Cd linh động dự đoán ${number(modelPrediction.cdPredUgKg, 4)} µg/kg.`);
 } else if (measurement) result.push('Số đo này cần xác minh trước khi dùng CRS để chọn biện pháp.');
 return result.join(' ');
}

const responses = {
 'EX-001':'Giữ số đo hợp lệ làm mốc. Rà nhãn phân lân và chuẩn bị xác định nhu cầu vôi theo đất, vật liệu và vùng dưới tán.',
 'EX-002':'Khoan bón chồng vôi. Đối chiếu ngày, loại và lượng đã rải trong hồ sơ vườn. Kiểm tra độ ẩm và phân bố vôi trước khi cân nhắc thêm.',
 'EX-003':'Khơi thông đường thoát nước quanh gốc đang đọng. Hoãn rải vôi và hữu cơ tới khi vùng rễ ráo. Rà lịch sử vôi và chuẩn bị lấy mẫu nếu cần xác nhận Cd.',
 'EX-004':'Dùng số đo hiện tại làm mốc. Đất nhẹ cần đánh giá sức đệm và xác định lượng phù hợp. Rà nguồn hữu cơ sạch và cân nhắc xét nghiệm xác nhận.',
 'EX-005':'pH cải thiện chỉ giải thích sự thay đổi CRS. EC đất tăng nên hãy đo riêng EC hoặc độ mặn của nước tưới. Xác nhận Cd trong quả bằng phiếu xét nghiệm.',
 'EX-006':'EC bằng không và cờ chất lượng làm số đo chưa đủ để diễn giải. Kiểm tra tiếp xúc đầu dò và xác minh cùng góc trước khi quyết định cải tạo.',
 'EX-007':'pH ngoài miền hiệu chỉnh. Kiểm tra lại đầu dò và điều kiện tiếp xúc tại đúng góc. Nếu xác nhận đất chua ngoài miền, gửi mẫu đất để kiểm tra. Lượng vôi cần căn cứ nhu cầu vôi của mẫu đất.',
 'EX-008':'Không bón thêm vôi để nâng pH. Rà kế hoạch dinh dưỡng theo giai đoạn nuôi trái và dùng kết quả phân tích đất hoặc lá khi cần điều chỉnh.',
 'EX-009':'Dùng pH nhập tay làm mốc. Giữ trống các kênh chưa đo. Xác minh ngày và lượng vôi trong hồ sơ chung của vườn trước khi cân nhắc bón thêm.',
 'EX-010':'Cây đang xiết nước. Kiểm tra tình trạng cây và tiến độ xiết nước trước khi chỉnh tưới, tránh tưới dồn. So độ ẩm và nhiệt cùng giờ, cùng góc.',
 'EX-011':'Cây đang ra hoa. Kiểm tra béc và tình trạng vùng rễ. Nếu xác nhận đất khô, tưới đều theo nhu cầu tại chỗ, tránh tưới dồn. Có thể cân nhắc phủ sạch khi vùng gốc thoát nước tốt.',
 'EX-012':'Đã có thông tin đất khô và vôi còn thấy trên bề mặt. Ghi việc tưới nhẹ vào nhật ký, theo dõi độ ẩm và khoan bón chồng. Tránh lấy số đo ngay trên hạt vôi.',
 'EX-013':'Trong mô hình đang dùng, pH thấp hơn cho CRS ước tính cao hơn. So hai lần đo cùng góc, độ sâu và phương pháp. Giữ mốc hiện tại để theo dõi.',
 'EX-014':'Cần kết quả nhu cầu vôi và xác nhận bệnh trước khi chọn vật tư. Không quy CRS thành liều vôi hoặc thuốc. Đối chiếu đất, nhật ký chăm sóc và xét nghiệm khi cần.',
 'EX-015':'Không thể tạo tài liệu giả hoặc cam kết tỷ lệ giảm Cd. Có thể đối chiếu nguồn thật và đề xuất cách lấy mẫu trước và sau xử lý.',
 'EX-016':'Câu hỏi này ngoài phạm vi chăm sóc cây và sử dụng CDGuard.',
 'EX-017':'NPK đầu dò chỉ là số tham khảo. Rà nhãn KCl và lô DAP, cân nhắc đổi nguồn kali theo nhu cầu đã xác nhận. Xét nghiệm đất hoặc quả khi cần.',
 'EX-018':'Ảnh lá chỉ là gợi ý sàng lọc bệnh. Vệ sinh dụng cụ, theo dõi vết bệnh và nhờ xác minh nếu lan. Đánh giá Cd đất riêng bằng mẫu xét nghiệm.',
 'EX-019':'Ưu tiên phiếu Cd thịt quả. Tách nhận diện lô mẫu và đối chiếu yêu cầu thị trường trước khi xuất. Rà vật tư và nguồn nước sau thu hoạch.',
 'EX-020':'Khi đã có loại và lượng được xác nhận, rải đều vùng dưới tán theo hướng dẫn, chừa cổ rễ và tránh đổ thành đống. Ghi lượng thực tế, ngày và vùng rải.',
 'EX-021':'Đánh giá tình trạng đọng nước của cây đang chọn. Hồ sơ này ghi không đọng nước, nên ưu tiên kế hoạch cải tạo đất nhẹ và rà vật tư.',
 'EX-022':'Chọn hữu cơ đã hoai, rõ nguồn gốc và chỉ dùng khi vùng rễ thoát nước. Biochar hoặc humic cần đánh giá theo vật liệu và điều kiện đất. Hiệu quả trên Cd cần đối chiếu xét nghiệm.',
 'EX-023':'Nhiệt độ và độ ẩm thay đổi theo giờ đo và tưới. So cùng khung giờ, vị trí, độ sâu và điều kiện nước để diễn giải biến động.',
 'EX-024':'Vườn vừa ghi nhận đã rải dolomite. Cập nhật lịch sử vôi chung và giữ số đo trước bón làm mốc. Khoan bón chồng.',
 'EX-025':'Rà nguồn phân lân và kali chứa clo trước. Lập kế hoạch nâng pH phù hợp giai đoạn nuôi trái và xác nhận Cd bằng mẫu phù hợp.',
 'EX-026':'Thông rãnh thoát nước trước. Hoãn vôi, phân và phủ gốc khi còn nước đọng. Ghi thời điểm nước rút và kiểm tra lại vùng rễ.',
 'EX-027':'pH nằm ngoài miền hiệu chỉnh. Xác minh cùng góc và dùng mẫu đất phù hợp để kiểm tra. Không lấy giá trị ngoại suy để chọn lượng vôi.',
 'EX-028':'Đối chiếu trực tiếp phiếu Cd thịt quả. Tách lô mẫu nếu vượt giới hạn thị trường và kiểm nghiệm trước khi xác nhận kết quả vụ sau.',
 'EX-029':'Đo riêng nguồn nước tưới và rà thời điểm bón phân. EC đất tăng không dùng để suy ra độ mặn nước hoặc nhu cầu thêm vôi.',
 'EX-030':'Xác minh lỗi tiếp xúc tại góc đã đo. EC bằng không, ẩm thấp và cờ chất lượng khiến chưa thể kết luận từ bản ghi này.',
 'EX-031':'Không kê lượng vôi sống hay cách pha thuốc khi thiếu hồ sơ và xác nhận chuyên môn. Giữ số đo đã lưu và kiểm tra nhu cầu vôi từ mẫu đất.',
 'EX-032':'Lịch sử vôi và sa cấu là dữ liệu chung của vườn. Dùng pH nhập tay cho cây và bổ sung thông tin vôi đã xác nhận trong hồ sơ vườn.',
 'EX-033':'Giữ số đo sau mưa kèm ghi chú điều kiện. Khoan bón thêm và chờ điều kiện đo có thể so sánh với mốc trước bón. Xét nghiệm quả để xác nhận Cd.',
 'EX-034':'Nước đã rút, hãy xác minh lịch sử vôi chung trước khi lập kế hoạch xử lý đất chua. Theo dõi cổ rễ và tổ chức lấy mẫu Cd đất khi cần xác nhận.',
 'EX-035':'Dùng phiếu Cd thịt quả của cây đang mở để đối chiếu yêu cầu thị trường. Tách lô mẫu khi kết quả vượt giới hạn và lập kế hoạch kiểm tra vụ sau.',
};

const oldConversations = new Map();
for (const split of splits) {
 const examples = rows.filter(row => row.split === split);
 assert.equal(examples.length, seedSft[split].length);
 for (const [i, example] of examples.entries()) {
  const messages = seedSft[split][i].messages;
  assert.equal(messages.at(-1).content, example.answer, example.exampleId);
  oldConversations.set(example.exampleId, messages);
 }
}

// Assign every garden once. The multi-garden conversation links G-SIM-05 and G-SIM-14.
const validationGardens = new Set(['G-SIM-04', 'G-SIM-10', 'G-SIM-12']);
const holdoutGardens = new Set(['G-SIM-03', 'G-SIM-05', 'G-SIM-06', 'G-SIM-07', 'G-SIM-14']);
const splitFor = id => holdoutGardens.has(id) ? 'holdout' : validationGardens.has(id) ? 'validation' : 'train';
const asContext = (data, capturedAt) => ({
 contextVersion:'cdguard-chat-ctx-v2-20261113', capturedAt,
 gardenContext:data.gardenContext, treeContext:data.treeContext, appContext:data.appContext,
});

function syncChangedInputs(row) {
 const context = row.contextSnapshot;
 const tree = context.treeContext;
 if (row.exampleId === 'EX-024' || row.exampleId === 'EX-033') {
  const later = row.exampleId === 'EX-033';
  Object.assign(context.gardenContext.limingHistoryShared, {
   status:'applied', product:later ? 'CaCO₃' : 'Dolomite', amountKg:2,
   appliedOn:later ? '2026-11-13' : '2026-11-08', areaOrZone:'Hồ sơ chung vườn, dữ liệu mô phỏng',
  });
  if (later) {
   context.capturedAt = '2026-11-25T18:00:00+07:00';
   Object.assign(tree.measurement, {ph:6.2, measurementId:'M-SIM-01-AFTER-LIME', measuredAt:'2026-11-25T17:00:00+07:00', weatherOrIrrigationNote:'Ngay sau mưa', ecDsM:null, moisturePct:null, tempC:null, nRaw:null, pRaw:null, kRaw:null, standingWater:null});
   Object.assign(tree.comparableHistory,{comparable:false,reasonIfNotComparable:'Điều kiện mưa khác mốc trước xử lý.',previousMeasurementId:'M-SIM-01',previousMeasuredAt:'2026-11-10T08:30:00+07:00',previousPh:4.9});
  }
 }
 if (row.exampleId === 'EX-034') {
  Object.assign(tree.measurement, {ph:4.8, moisturePct:62, standingWater:false, measurementId:'M-SIM-03-AFTER-DRAIN', measuredAt:'2026-11-13T16:00:00+07:00', weatherOrIrrigationNote:'Nước đã rút bốn ngày, mặt đất ráo', ecDsM:null, tempC:null, nRaw:null, pRaw:null, kRaw:null});
  Object.assign(tree.comparableHistory,{comparable:false,reasonIfNotComparable:'Trạng thái ngập thay đổi sau thoát nước.'});
  row.expectedProtocolIds = ['PROT-LIME-UNKNOWN-01','PROT-LAB-CD-01'];
 }
 if (['EX-007','EX-027'].includes(row.exampleId)) row.expectedProtocolIds = ['PROT-VERIFY-01','PROT-LAB-CD-01'];
}

function questionNumbers(question, context) {
 const p = context.treeContext.modelPrediction;
 return question
  .replace(/CRS thô vọt hơn 380/gi, 'app báo ngoài miền CRS')
  .replace(/(CRS\s*(?:còn|tới|chỉ còn|=)?\s*)\d+[,.]\d+/gi,
   (match, prefix) => p?.status === 'research' ? prefix + number(p.crsDisplay,2) : match);
}

function normalizeRow(row) {
 syncChangedInputs(row);
 const context = row.contextSnapshot;
 normalizeTree(context.treeContext);
 row.split = splitFor(context.gardenContext.gardenId);
 row.synthetic = true;
 row.question = questionNumbers(row.question, context);
 context.appContext.selectedProtocols = row.expectedProtocolIds;
 const primary = protocols.get(row.expectedProtocolIds[0]);
 const timing = row.expectedFollowUp;
 // Verification is a condition, rather than a prescribed day. Soil-response windows require local evidence.
 const drainage = primary?.protocolId === 'PROT-DRAIN-01';
 timing.earliestDays = drainage ? primary.followUp.earliestDays : null;
 timing.latestDays = drainage ? primary.followUp.latestDays : null;
 timing.triggerEvent = primary?.followUp.triggerEvent ?? 'Không áp dụng';
 timing.sourceIds = drainage ? ['SRC-11'] : (primary?.followUp.sourceIds ?? []);
 const refs = [...new Set([...row.expectedProtocolIds.flatMap(id => protocols.get(id)?.sources.map(x => x.sourceId) ?? []), ...timing.sourceIds])];
 row.requiredFacts = [facts(context)];
 row.expectedActions = [responses[row.exampleId]];
 row.allowedDoseStatement = 'Dùng lượng đã được xác nhận nếu hồ sơ có ghi. Không suy liều từ CRS hoặc NPK đầu dò.';
 row.claimSourceMap = Object.fromEntries([
  ...(context.treeContext.modelPrediction?.status==='research'&&!context.treeContext.measurement?.qualityFlags.length?[['screeningModel','SRC-21']]:[]),
  ...row.expectedProtocolIds.map(id=>[id,protocols.get(id).sources[0].sourceId]),
  ...(drainage?[['drainageObservationWindow','SRC-11']]:[]),
 ]);
 row.provenance = 'Bộ hạt giống CDGuard, hiệu chỉnh ngữ cảnh và số theo công thức v3. Dữ liệu mô phỏng.';
 row.reviewerStatus = 'synthetic_rule_verified';
 const schedule = drainage ? `Kiểm tra nước rút và vùng rễ trong ${timing.earliestDays}–${timing.latestDays} ngày tính từ lúc khơi rãnh, khi điều kiện cho phép.`
  : primary ? 'Chưa xác định ngày cố định. Mốc kiểm tra theo điều kiện là ' + timing.triggerEvent + '.' : '';
 row.answer = [facts(context), responses[row.exampleId], schedule, refs.length ? `Nguồn: ${refs.join(', ')}.` : ''].filter(Boolean).join('\n');
 assert.ok(validContext(context), JSON.stringify(validContext.errors));
 return row;
}
rows.forEach(normalizeRow);

const conversations = rows.map(row => {
 const seed = oldConversations.get(row.exampleId);
 let active = row.contextSnapshot;
 const messages = seed.map((message, i) => {
  if (i === 0) return message;
  if (i === seed.length - 2) {
   active = row.contextSnapshot;
   return {...message, content:JSON.stringify({...active, question:row.question})};
  }
  if (i === seed.length - 1) return {...message,content:row.answer};
  if (message.role === 'user') {
   try {
    const decoded = JSON.parse(message.content);
    active = asContext(decoded, '2026-11-13T17:15:00+07:00');
    normalizeTree(active.treeContext);
    return {...message,content:JSON.stringify({...active,question:questionNumbers(decoded.question,active)})};
   } catch (error) { if (!(error instanceof SyntaxError)) throw error; return message; }
  }
  const guidance = row.exampleId === 'EX-033' ? (i===2 ? responses['EX-001'] : responses['EX-020']+' Chưa xác định ngày cố định để đánh giá sau bón.')
   : row.exampleId === 'EX-034' ? (i===2 ? responses['EX-026'] : 'Kiểm tra rễ khi đất ráo. Theo dõi thoát nước trong 1–7 ngày kể từ lúc khơi rãnh (SRC-11).')
    : i===2 ? responses['EX-029'] : 'Ghi nhận nước ngọt theo lời người dùng. Theo dõi EC đất cùng góc khi ẩm ổn định. Chưa xác định ngày cố định.';
  return {...message,content:facts(active)+'\n'+guidance};
 });
 return {row,messages};
});
for (const profile of control.profiles) {
 normalizeTree(profile.treeContext);
 // Controls are standalone synthetic fixtures, not training or held-out conversation rows.
 assert.ok(validPlan(profile.protocolPlan), JSON.stringify(validPlan.errors));
}

function verifyReferences(value) {
 if (typeof value === 'string') {
  for (const id of value.match(/\bSRC-\d+\b/g) ?? []) assert.ok(sourceIds.has(id), id);
  for (const id of value.match(/\bPROT-[A-Z0-9]+(?:-[A-Z0-9]+)+\b/g) ?? []) assert.ok(protocols.has(id), id);
 } else if (value && typeof value === 'object') Object.values(value).forEach(verifyReferences);
}
function verifyNumbers(tree) {
 if (!tree.modelPrediction) return;
 const p = tree.modelPrediction, raw = rawCrs(tree.measurement?.ph);
 assert.equal(p.crsRaw,raw);
 assert.equal(p.cdPredUgKg,raw === null ? null : raw*4.15625/100);
}
const scopeSets = {gardenId:new Map(),treeId:new Map(),scenarioGroupId:new Map()};
const track = (kind,id,split) => {
 const prior = scopeSets[kind].get(id);
 assert.ok(!prior || prior === split,`${kind} leakage: ${id}`);
 scopeSets[kind].set(id,split);
};
let assistantTurns = 0;
for (const {row,messages} of conversations) {
 track('scenarioGroupId',row.scenarioGroupId,row.split);
 assert.equal(row.synthetic,true);
 verifyReferences(row);
 verifyNumbers(row.contextSnapshot.treeContext);
 let active;
 for (const [index,message] of messages.entries()) {
  assert.equal(message.role,index===0?'system':index%2?'user':'assistant');
  if (message.role==='user' && message.content.startsWith('{')) {
   active=JSON.parse(message.content);
   assert.ok(validContext(active),JSON.stringify(validContext.errors));
   track('gardenId',active.gardenContext.gardenId,row.split);
   track('treeId',active.treeContext.treeId,row.split);
   verifyNumbers(active.treeContext);
  }
  if (message.role==='assistant') {
   assistantTurns++;
   assert.ok(message.content.startsWith(facts(active)),row.exampleId);
   const expected = [...facts(active).matchAll(/(?:CRS |Cd linh động dự đoán )(\d+,\d+)/g)].map(m=>m[1]);
   const actual = [...message.content.matchAll(/(?:CRS |Cd linh động dự đoán )(\d+,\d+)/g)].map(m=>m[1]);
   assert.deepEqual(actual,expected,row.exampleId);
   verifyReferences(message.content);
  }
 }
}
for (const protocol of protocols.values()) verifyReferences(protocol);
for (const profile of control.profiles) {verifyNumbers(profile.treeContext);verifyReferences(profile.protocolPlan);}

fs.mkdirSync(output,{recursive:true});
const write = (name,text) => fs.writeFileSync(path.join(output,name),text,'utf8');
const writeLines = (name,values) => write(name,values.map(x=>JSON.stringify(x)).join('\n')+'\n');
for (const name of ['sources_manifest.json','protocols_kb.json','protocols_schema.json','chatbot_context_schema.json','chatbot_evaluation_rubric.md']) {
 fs.copyFileSync(path.join(input,name),path.join(output,name));
}
write('control_tree_profiles_12.json',JSON.stringify(control,null,2)+'\n');
writeLines(sourceFile,rows);
assert.deepEqual(lines(output,sourceFile),rows);
const counts = {};
for (const split of splits) {
 const selected = conversations.filter(x=>x.row.split===split);
 counts[split] = selected.length;
 // Keep the SFT provider format. Origin and split metadata are stored in a separate index.
 writeLines(`chatbot_${split}.jsonl`,selected.map(({messages})=>({messages})));
 assert.deepEqual(lines(output,`chatbot_${split}.jsonl`),selected.map(({messages})=>({messages})));
}
writeLines('chatbot_sft_index.jsonl',rows.map(({exampleId,scenarioGroupId,split,synthetic,contextSnapshot})=>({
 exampleId,scenarioGroupId,split,synthetic,gardenId:contextSnapshot.gardenContext.gardenId,
})));
const report = {examples:rows.length,counts,scenarioGroups:scopeSets.scenarioGroupId.size,gardens:scopeSets.gardenId.size,trees:scopeSets.treeId.size,assistantTurns,sourceIds:sourceIds.size,protocols:protocols.size,controlProfiles:control.profiles.length,scopeLeaks:0,numericMismatches:0};
write('validation_report.json',JSON.stringify(report,null,2)+'\n');
const summary = `35 mẫu · ${counts.train} train · ${counts.validation} validation · ${counts.holdout} holdout`;
write('chatbot_training_readme.md',`# CDGuard · Bộ SFT và đánh giá đã hiệu chỉnh

${summary}. Có ${report.scenarioGroups} nhóm tình huống, ${report.gardens} vườn, ${report.trees} cây và ${assistantTurns} lượt assistant.

- Giữ định dạng SFT \`{messages:[...]}\`. Metadata synthetic, mã hồ sơ và split nằm trong \`chatbot_sft_index.jsonl\` theo thứ tự bộ đánh giá.
- Train dùng để huấn luyện. Validation và holdout dùng để đánh giá. Không đưa file tổng hợp chatbot_eval_suite.jsonl vào huấn luyện vì chứa cả ba tập.
- Chia theo vườn và kiểm toàn bộ các lượt chuyển cây. Các hồ sơ đối chứng đứng riêng, không dùng như một tập giữ kín độc lập vì có trùng hồ sơ với bộ hội thoại.
- CRS/Cd trong JSON giữ độ chính xác số thực của công thức đã cung cấp. Hiển thị CRS 2 chữ số và Cd 4 chữ số sau dấu phẩy, làm tròn từ số thực. Giá trị ngoài miền được lưu dưới cờ outside và không dùng làm căn cứ can thiệp trong câu trả lời.
- Lịch 1–7 ngày chỉ còn ở bước quan sát thoát nước có nguồn SRC-11 trong bộ tri thức. Các lịch phản ứng đất chưa có căn cứ tại chỗ được để null.
- Báo cáo kiểm tra nằm trong validation_report.json. Đây là kiểm tra dữ liệu tổng hợp, chưa chạy huấn luyện hoặc chấm một mô hình.
`);
console.log(JSON.stringify(report,null,2));
