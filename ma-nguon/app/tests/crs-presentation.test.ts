import test from 'node:test'; import assert from 'node:assert/strict';
import {formatCrSValue,readingCountLabel} from '../src/services/crsPresentation';
test('Vietnamese decimals and actual filtered totals',()=>{assert.equal(formatCrSValue(5.4),'5,4');assert.equal(readingCountLabel(50,60),'50/60 số đo đủ điều kiện');});
