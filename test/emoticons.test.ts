import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emojify } from '../src/lib/emoticons.ts';

test('emoticons become emoji only as whole tokens', () => {
  assert.equal(emojify(':) szia :D'), '🙂 szia 😃');
  assert.equal(emojify('köszi :-) !'), 'köszi 🙂 !');
  assert.equal(emojify('jó :P.'), 'jó 😛.');
  assert.equal(emojify('<3 és ;)'), '❤️ és 😉');
  assert.equal(emojify('http://zbcapp.hu 10:30 a:b'), 'http://zbcapp.hu 10:30 a:b');
  assert.equal(emojify('B) menő'), '😎 menő');
  assert.equal(emojify(''), '');
  // typing mode: converts once a space / punctuation follows, never at the end of what is being typed
  assert.equal(emojify('szia :)', true), 'szia :)');
  assert.equal(emojify('szia :) ', true), 'szia 🙂 ');
  assert.equal(emojify('http:/', true), 'http:/');
  assert.equal(emojify('jó :D!', true), 'jó 😃!');
});
