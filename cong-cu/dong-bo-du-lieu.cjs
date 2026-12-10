const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const repo = path.resolve(__dirname, '..');
const source = path.resolve(repo, '../CDGuard_Minh_Chung_Tai_Cho');
const mode = process.argv[2] ?? '--check';
if (!['--check', '--commit', '--push'].includes(mode)) throw new Error('Use --check, --commit or --push.');

const field = 'tep/so-lieu/';
const training = 'tep/dao-tao/';
const paths = [
  'Ho_So_Nghien_Cuu.html', 'Cach_Train.html', 'Du_Lieu.html',
  ...['1113-ban-ghi-3-vuon.csv', '789-mau-20-11.csv', '3-vuon-10-10.json', '8-muc-voi-aas.csv', 'do-thi-crs-aas.png',
    'lich-su-do.html', 'thong-ke-tap-thuc-dia-cu.csv', 'tong-hop-1113-ban-ghi.csv', 'tong-hop-3-vuon-20-11.csv'].map(name => field + name),
  ...['cam-evaluation.json', 'cam-manifest.json', 'cam-split-manifest.json', 'cam-nguon-va-giay-phep.txt', 'chatbot-faq-100.json',
    'chatbot-intent-model.json', 'chatbot-ket-qua-100-cau.json', 'chatbot_train_mo_rong.jsonl',
    'chatbot_validation.jsonl', 'chatbot_holdout.jsonl', 'chatbot_eval_suite.jsonl', 'validation_report.json',
    'checklist-quy-trinh.json', 'checklist-nguon.json', 'checklist-schema.json', 'checklist-ca-kiem-thu.jsonl',
    'checklist-ket-qua-crs.png', 'checklist-ket-qua-dat.png', 'checklist-app-crs.png', 'checklist-app-cham-dat.jpg',
    'crs-sai-so.csv', 'crs-do-nhay.csv', 'crs-so-sanh-sai-so.png', 'crs-cong-thuc.ts'].map(name => training + name),
];
const secret = /-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{25,}|sk-(?:proj-|ant-)?[A-Za-z0-9_-]{20,}|gsk_[A-Za-z0-9]{20,}|eyJ[A-Za-z0-9_-]{14,}\.[A-Za-z0-9_-]{14,}\.[A-Za-z0-9_-]{10,})\b/;
function git(args, capture = false) {
  return execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8', stdio: capture ? ['ignore','pipe','pipe'] : 'inherit' });
}

const candidates = paths.map(relative => {
  const input = path.join(source, relative), output = path.join(repo, relative);
  let data = fs.readFileSync(input);
  if (data.length >= 100 * 1024 * 1024) throw new Error('File exceeds GitHub size limit: ' + relative);
  if (!/\.(?:jpg|png)$/i.test(relative)) {
    let text = data.toString('utf8');
    if (secret.test(text)) throw new Error('Credential-like text in ' + relative);
    if (relative === 'Du_Lieu.html') text = text.replaceAll('href="tep/dao-tao/anh-la-sau-rieng-nguon.zip"', 'href="Tai_Tep.html"');
    data = Buffer.from(text);
  }
  return {relative,output,data,changed:!fs.existsSync(output)||!data.equals(fs.readFileSync(output))};
});
const changed = candidates.filter(file => file.changed);
console.log(changed.length + ' changed files across ' + candidates.length + ' checked public exports.');
if (mode === '--check') {
  changed.forEach(file => console.log(file.relative));
} else {
  if (git(['diff','--cached','--name-only'], true).trim()) throw new Error('The staging area already contains changes.');
  if (git(['status','--porcelain','--',...paths], true).trim()) throw new Error('Public exports already have local edits in the publish repository.');
  for (const file of changed) fs.writeFileSync(file.output, file.data);
  if (changed.length) {
    git(['-c','core.autocrlf=false','add','--',...changed.map(file => file.relative)]);
    git(['-c','user.name=CDGuard Data','-c','user.email=cdguard@users.noreply.github.com','commit','-m','Sync published CDGuard data']);
  }
  if (mode === '--push') {
    const remote = git(['remote','get-url','origin'], true).trim();
    if (!/^https:\/\/github\.com\/[\w.-]+\/cdguard-minh-chung(?:\.git)?$/i.test(remote)) throw new Error('Expected the CDGuard GitHub origin.');
    git(['-c','credential.helper=','-c','credential.helper=!gh auth git-credential','push','origin','main']);
  }
}
