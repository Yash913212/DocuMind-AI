import test from 'node:test';
import assert from 'node:assert/strict';
import { chatStream, cleanLegacySession, PrivacyRefusal } from '../src/utils/chatStream.js';
import { changedParts } from '../src/utils/passageDiff.js';

const stream = (...events) => new Response(events.map(e => 'data: ' + JSON.stringify(e) + '\n\n').join(''));
async function consume(response) {
  const accepted = [];
  for await (const event of chatStream(response)) accepted.push(event);
  return accepted;
}
test('privacy refusals, incomplete streams and errors never complete a turn', async () => {
  await assert.rejects(consume(stream({type:'sources',query_type:'privacy'}, {type:'end'})), PrivacyRefusal);
  await assert.rejects(consume(new Response('{"code":"private_mode_required"}', {status:403})), PrivacyRefusal);
  await assert.rejects(consume(stream({type:'content', token:'partial'})), /completion/);
  await assert.rejects(consume(stream({type:'end', status:'error'})));
  assert.equal((await consume(stream({type:'end', evidence:{status:'matched'}})))[0].evidence.status, 'matched');
});
test('legacy refusal pairs and titles never reenter normal conversation history', () => {
  const kept = {role:'assistant', content:'Earlier text'};
  const session = {title:'blocked', messages:[kept, {role:'user',content:'blocked'}, {role:'assistant',content:"I can't process or provide personal financial details, home records, or credentials in Normal mode. Switch to Private mode."}]};
  const safe = cleanLegacySession(session);
  assert.deepEqual(safe.messages,[kept]);
  assert.ok(!JSON.stringify(safe).includes('blocked'));
  assert.equal(cleanLegacySession(safe),safe);
  assert.equal(cleanLegacySession({...session,privacyMode:'private'}).messages.length,3);
});
test('passage highlights preserve case-sensitive units and Telugu text', () => {
  assert.deepEqual(changedParts('Power 5 mW today','Power 5 MW today'), ['Power 5 ','mW',' today']);
  assert.deepEqual(changedParts('పీడనం 25 బార్','పీడనం 20 బార్'), ['పీడనం ','25',' బార్']);
});
