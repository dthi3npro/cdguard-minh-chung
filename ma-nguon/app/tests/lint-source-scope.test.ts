import test from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
test('TypeScript checks source/tests/benchmarks and excludes generated web/native copies',()=>{
 const root=fileURLToPath(new URL('../',import.meta.url));const config=ts.readConfigFile(path.join(root,'tsconfig.json'),ts.sys.readFile);
 const parsed=ts.parseJsonConfigFileContent(config.config,ts.sys,root);const names=parsed.fileNames.map(f=>f.replace(/\\/g,'/'));
 for(const file of ['src/utils/phSensitivity.ts','server/chatRequestGuard.ts','scripts/khkt/fault-injection.ts','tests/ph-sensitivity.test.ts'])assert.ok(names.some(n=>n.endsWith('/'+file)),file);
 assert.equal(names.filter(n=>n.startsWith(root.replace(/\\/g,'/')+'dist/')).length,0);
 assert.equal(names.filter(n=>n.includes('/android/app/src/main/assets/public/')).length,0);
});
