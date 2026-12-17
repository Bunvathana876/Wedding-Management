import {test} from 'node:test';
import assert from 'node:assert/strict';
import {LoginLimit} from '../apps/api/dist/login-limit.js';

test('login limit is per normalized account and opens after five minutes',()=>{
  const limit = new LoginLimit();
  for(let i=0;i<10;i++) assert.equal(limit.admit('a@example.test',0),true);
  assert.equal(limit.admit('a@example.test',1),false);
  assert.equal(limit.admit('b@example.test',1),true);
  assert.equal(limit.admit('a@example.test',300000),true);
});
