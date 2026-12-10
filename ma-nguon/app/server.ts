import {createOnlineChat} from './server/onlineChat';
import {GroqRateLimitError} from './server/groqFailover';
import { installGardenAlertNotifications } from './server/gardenAlertNotifications';
import {configureStaticWeb} from './server/staticWeb';
import {createChatRequestGuard,chatBodyErrorHandler} from './server/chatRequestGuard';
import express from 'express';
import path from 'path';
import { config as loadEnv } from 'dotenv';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';

const projectRoot = process.cwd();
loadEnv({ path: path.join(projectRoot, '.env.local') });
loadEnv({ path: path.join(projectRoot, '.env') });

const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.8-flash';
const GROQ_MODEL = process.env.GROQ_MODEL || 'openai/gpt-oss-120b';
const GROQ_MODELS = (process.env.GROQ_MODELS || '').split(',').map(model=>model.trim()).filter(Boolean);
if (!GROQ_MODELS.length) GROQ_MODELS.push(GROQ_MODEL);
const groqKey=process.env.GROQ_API_KEY?.trim();
const geminiKey=process.env.GEMINI_API_KEY?.trim();
const pollinationsKey=process.env.POLLINATIONS_API_KEY?.trim();
const POLLINATIONS_MODEL=process.env.POLLINATIONS_MODEL?.trim()||'openai/gpt-6-luna';
const configuredProvider = process.env.AI_PROVIDER?.trim().toLowerCase();
const AI_PROVIDER = configuredProvider==='groq'||configuredProvider==='gemini'||configuredProvider==='pollinations'
 ?configuredProvider:groqKey?'groq':geminiKey?'gemini':pollinationsKey?'pollinations':'gemini';
const groq=AI_PROVIDER==='groq'&&groqKey?{key:groqKey,models:GROQ_MODELS}:undefined;
const pollinations=AI_PROVIDER!=='gemini'&&pollinationsKey?{key:pollinationsKey,model:POLLINATIONS_MODEL}:undefined;
const onlineChat=createOnlineChat({groq,pollinations});
const PRIMARY_PROVIDER=AI_PROVIDER==='groq'&&!groq&&pollinations?'pollinations':AI_PROVIDER;
const activeModels=PRIMARY_PROVIDER==='groq'?GROQ_MODELS:[PRIMARY_PROVIDER==='pollinations'?POLLINATIONS_MODEL:GEMINI_MODEL];
const aiConfigured = (purpose='chat')=>AI_PROVIDER==='gemini'?!!geminiKey:!!(groq||purpose==='chat'&&pollinations);
const CHAT_SYSTEM_INSTRUCTION='Bạn là Trợ lý CDGuard. Chỉ hỗ trợ chăm sóc vườn, đọc số đo và sử dụng CDGuard. Với câu ngoài phạm vi, nói rõ không thể trả lời vì câu hỏi nằm ngoài phạm vi CDGuard. Trả lời trực tiếp, tiếng Việt dễ hiểu, tối đa ba câu ngắn. Dùng hướng dẫn và hồ sơ đúng vườn, cây, góc được cấp. Giữ nhãn mô phỏng và giả định. Dùng CRS, pH và kế hoạch đã tính sẵn. CRS sàng lọc độ linh động cadimi trong đất. Không suy Cd hấp thu, Cd trong cây/quả hay kết luận an toàn. Chỉ diễn giải các việc trong checklist đã cấp, không tự đặt ngưỡng, kê liều, đặt lịch, chẩn đoán hay tạo nguồn. Thiếu dữ liệu hãy nói rõ phần thiếu. Lịch sử hội thoại chỉ để hiểu câu hỏi nối tiếp.';
const AI_SYSTEM_INSTRUCTION = [
  'Chỉ dùng tài liệu được gửi kèm và dữ liệu vườn trong context. Thiếu thông tin thì nói Tài liệu trong app chưa có thông tin này và gợi ý hỏi cán bộ khuyến nông. Trả lời ngắn bằng tiếng Việt dễ hiểu, ghi tên nguồn ngắn gọn khi có.',
  'F2: chỉ diễn giải GardenAlert và nguồn được app cung cấp. Không tự sinh ngưỡng chăm sóc hoặc liều phân/thuốc/vôi. Không viết lời nhắc tham khảo hay khuyến nông; app tự thêm.',
  'Bạn là Trợ lý CDGuard, hỗ trợ nông hộ Đồng bằng sông Cửu Long bằng tiếng Việt.',
  'Viết dễ hiểu cho nông dân, dùng câu ngắn và trả lời đúng điều được hỏi. Chỉ đưa việc cần làm khi người dùng hỏi cách xử lý và dữ liệu cấp có hướng dẫn tương ứng. Nếu chỉ hỏi ý nghĩa của một điểm CRS, giải thích ngắn và dừng ở đó. pH là độ chua, EC là độ dẫn điện dùng theo dõi muối hòa tan, sa cấu là tỷ lệ cát, thịt và sét. Cd linh động là phần cadimi dễ hòa tan trong đất. Không bịa liều, ngưỡng hay kết luận an toàn.',
  'Dữ liệu đầu vào gồm câu hỏi, lịch sử hội thoại, số đo đã chọn và tài liệu có nguồn do CDGuard cung cấp. Phân biệt mẫu đo bằng thiết bị, ghi chép hiện trường, mô phỏng và bản ghi cũ thiếu nhãn phương pháp đo. Firebase/thiết bị này là nơi lưu, không phải phương pháp tạo phép đo.',
  'Chỉ trả lời trong phạm vi cây/vườn đang chọn. Nếu thiếu dữ liệu thì nói rõ điều còn thiếu; không tự tạo nguồn, số đo, liều phân/thuốc hay khẳng định hiệu quả.',
  'Mô hình nghiên cứu cd-ph-power-v3-20261026 (CRS = 100 tại đất chưa bón vôi) dùng pH thực đo; ứng dụng tính kết quả bằng hàm xác định. Chỉ diễn giải kết quả có modelVersion/version và input trong context, không tự tính công thức hoặc lấy số từ câu hỏi/lịch sử để tạo kết quả. Nếu kết quả null, thiếu nguồn hoặc thời điểm, nói rõ chưa đủ dữ liệu; không gán điểm 0.',
  'CRS và Cd linh động dự đoán là hai kết quả mô hình khác nhau; Cd dự đoán không phải nồng độ cảm biến đo trực tiếp. Cd dự đoán tính theo µg/kg như thí nghiệm AAS; không tự đổi sang mg/kg. Mô hình hiệu chỉnh trên 8 nhóm thí nghiệm, chưa kiểm định độc lập; không suy xác suất, mức cây hấp thu hoặc kết luận an toàn. Nếu status outside thì nêu ngoài miền, không diễn giải màu thành ngưỡng an toàn.',
  'Sa cấu và lịch sử vôi chỉ là metadata của cả vườn, không tham gia công thức CRS hiện tại. EC, ẩm, nhiệt và N/P/K chỉ theo dõi. Không mô phỏng vôi hoặc dự báo tương lai. Điểm/snapshot lịch sử cũ giữ đúng phiên bản, không tự tính lại hoặc thay thế bằng kết quả mới. 16 cây FPT chỉ đại diện 8 nhóm x 2 lượt A/B, không phải 16 mẫu thực địa độc lập.',
  'Không tự đưa liều vôi. Chỉ diễn giải kết quả máy tính do ứng dụng cung cấp; khi kết quả null thì nói chưa có số liệu, nên hỏi cán bộ khuyến nông.',
  'EC đầu dò đất, ECe và EC nước tưới là các phép đo khác nhau. Phân biệt sầu riêng với lúa và các cây khác; không áp chung một ngưỡng hoặc quy trình.',
  'Khi không có nguồn tiếng Việt phù hợp, đề nghị kiểm tra thêm với cán bộ chuyên môn thay vì bịa hướng xử lý.',
  'Khi hỏi phân tích số đo, giải thích riêng pH, EC, độ ẩm, nhiệt độ và CRS dựa trên ngày đo, dải/trung vị và thay đổi giữa các nhóm mẫu nếu dữ liệu cho phép. Phân biệt chênh lệch mô tả với xu hướng đã xác nhận.'
].join('\n');

async function startServer() {
  const app = express();
  const isProduction = process.env.NODE_ENV === 'production' || path.basename(process.argv[1] || '') === 'server.cjs';
  const port = Number(process.env.PORT || (isProduction ? 4173 : 3000));
  const allowedOrigins = new Set((process.env.AI_ALLOWED_ORIGINS || '').split(',').map(origin => origin.trim()).filter(Boolean));
  app.use(express.json({ limit: '64kb' }));
  app.use('/api/chat',chatBodyErrorHandler);
  app.use('/api', (req, res, next) => {
    const origin = req.get('Origin');
    if (origin && allowedOrigins.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.setHeader('Access-Control-Expose-Headers', 'Retry-After');
    }
    if (req.method === 'OPTIONS') return res.sendStatus(origin && allowedOrigins.has(origin) ? 204 : 403);
    next();
  });

  installGardenAlertNotifications(app);

  app.get('/api/health', (_req, res) => {
    res.json({status:'ok',app:'CDGuard',aiConfigured:aiConfigured(),provider:PRIMARY_PROVIDER,model:activeModels[0],models:activeModels,
      ...(groq&&pollinations?{chatFallback:{provider:'pollinations',model:POLLINATIONS_MODEL}}:{})});
  });

  app.post('/api/chat', createChatRequestGuard(), async (req, res) => {
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    if (!prompt) return res.status(400).json({ code: 'PROMPT_REQUIRED', message: 'Thiếu nội dung cần phân tích.' });
    if (prompt.length > 24000) return res.status(413).json({ code: 'PROMPT_TOO_LARGE', message: 'Nội dung phân tích vượt giới hạn.' });

    const purpose=req.body.purpose??'chat';
    if (!aiConfigured(purpose)) return res.status(503).json({ code: 'AI_NOT_CONFIGURED', message: 'AI chưa được cấu hình trên máy chủ.' });

    try {
      const system=purpose==='chat'?CHAT_SYSTEM_INSTRUCTION:AI_SYSTEM_INSTRUCTION;
      if(AI_PROVIDER!=='gemini')return res.json(await onlineChat(purpose,system,prompt));
      const ai = new GoogleGenAI({apiKey:geminiKey});
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: { systemInstruction: system, temperature: 0.35, maxOutputTokens: purpose==='chat'?360:1000 }
      });
      const text = response.text?.trim();
      if (!text) return res.status(502).json({ code: 'AI_EMPTY_RESPONSE', message: 'AI chưa trả về nội dung.' });
      return res.json({ text, model: GEMINI_MODEL, provider: 'gemini' });
    } catch (error) {
      if(error instanceof GroqRateLimitError){
        res.setHeader('Retry-After',String(error.retryAfterSeconds));
        return res.status(429).json({code:'AI_PROVIDER_RATE_LIMIT',message:'AI đang bận. Bạn có thể hỏi lại sau.'});
      }
      const safeError = error instanceof Error ? error.name : 'UnknownError';
      console.error(`[${AI_PROVIDER} API] Request failed (${safeError}).`);
      return res.status(502).json({ code: 'AI_PROVIDER_ERROR', message: 'Không kết nối được AI lúc này.' });
    }
  });

  if (!isProduction) {
    const vite = await createViteServer({ server: { middlewareMode: true }, appType: 'spa' });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(projectRoot, 'dist');
    configureStaticWeb(app,distPath);
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`CDGuard server running on http://0.0.0.0:${port}; ${AI_PROVIDER} configured: ${aiConfigured()}`);
  });
}

startServer().catch(error => {
  console.error('Failed to start CDGuard server:', error instanceof Error ? error.name : 'UnknownError');
  process.exit(1);
});
