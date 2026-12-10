import test from 'node:test';
import assert from 'node:assert/strict';
import {formatBuildVersion} from '../src/services/buildVersion';
test('build label formats timestamp and version for Vietnam',()=>{
 assert.equal(formatBuildVersion('2026-10-28T01:30:00.000Z','abc1234'),'28/10 08:30 · abc1234');
});
