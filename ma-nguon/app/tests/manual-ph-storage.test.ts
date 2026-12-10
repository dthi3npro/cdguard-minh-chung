import test from 'node:test'; import assert from 'node:assert/strict'; import {manualPhKey,manualPhId} from '../src/services/manualPhStorage';
test('manual pH uses account-specific keys and supports insecure LAN',()=>{assert.notEqual(manualPhKey('a'),manualPhKey('b'));assert.match(manualPhId({} as Crypto),/^manual-/);});
