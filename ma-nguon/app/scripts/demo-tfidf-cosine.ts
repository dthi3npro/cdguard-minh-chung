import { parseArgs } from 'node:util';
import { chatSafetyGate } from '../src/services/chatSafetyGate';
import { chatPlain, MIN_CHAT_DOMAIN_COSINE, tfidfRuleGate, type FaqBand } from '../src/services/tfidfRuleGate';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    band: { type: 'string' },
    help: { type: 'boolean', short: 'h' },
  },
});

const question = positionals.join(' ').trim();
if (values.help || !question) {
  console.log('Chạy: npx tsx scripts/demo-tfidf-cosine.ts "Cách đo đất quanh tán cây?" [--band low|medium|high|very_high]');
  process.exit(values.help ? 0 : 1);
}

function isFaqBand(value: string | undefined): value is FaqBand {
  return value === 'low' || value === 'medium' || value === 'high' || value === 'very_high';
}

if (values.band !== undefined && !isFaqBand(values.band)) {
  console.error('Mức CRS hợp lệ: low, medium, high, very_high.');
  process.exit(1);
}

console.log('Câu hỏi:', question);
console.log('Chuẩn hóa tiếng Việt:', chatPlain(question));
console.log('So khớp:', 'TF-IDF 1-gram và 2-gram, chuẩn hóa L2, tính cosine');

const safety = chatSafetyGate(question);
console.log('Cosine cao nhất:', safety.similarity.toFixed(6));
console.log('Ngưỡng truy xuất:', MIN_CHAT_DOMAIN_COSINE);
console.log('Kiểm tra an toàn:', safety.state);

if (safety.state === 'allow') {
  // Mức CRS nhập ở đây phục vụ minh họa. App lấy mức từ kết quả của cây đang chọn.
  const result = tfidfRuleGate(question, isFaqBand(values.band) ? values.band : null);
  console.log('Ý định Naive Bayes:', result.intent ?? '—');
  console.log('Mức CRS dùng lọc FAQ:', result.band ?? '—');
  if (result.top.length) {
    console.log('FAQ được chọn:');
    for (const { entry, cosine } of result.top) {
      console.log(`  ${entry.id} · ${cosine.toFixed(6)} · ${entry.question}`);
    }
  } else {
    console.log('Chưa có FAQ phù hợp.');
  }
} else {
  console.log(safety.reason);
}
