import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('main Home keeps navigation in normal flow without a floating guide or reserved padding',()=>{
 const css=readFileSync('src/index.css','utf8'),app=readFileSync('src/App.tsx','utf8');
 assert.doesNotMatch(app,/cdg-guide-float|data-guide-visible/);
 assert.doesNotMatch(css,/cdg-guide-float|data-guide-visible/);
 assert.match(css,/\.cdg-app>\.cdg-bottom-nav\{position:relative/);
 assert.match(css,/\.dss-home-shortcuts/);
});
