import test from 'node:test';
import assert from 'node:assert/strict';
import { classify } from '../src/safety.js';
import { handleChat } from '../src/chat.js';

const BASE = 'https://medi.example';
let ipN = 0;
function req(body, { origin, ip, raw, type = 'application/json' } = {}) {
  const headers = { 'content-type': type, 'cf-connecting-ip': ip || `1.1.1.${++ipN}` };
  if (origin) headers.origin = origin;
  return new Request(BASE + '/api/chat', { method: 'POST', headers, body: raw ?? JSON.stringify(body) });
}
const msgs = (t) => ({ messages: [{ role: 'user', text: t }] });
const ENV = { GEMINI_API_KEY: 'test-key', GEMINI_MODEL: 'test-model' };
function fakeGemini(text, calls) {
  return async (url, init) => {
    calls.push({ url, init });
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status: 200 });
  };
}

test('classify: nhận diện các trường hợp cần trả lời cố định', () => {
  assert.equal(classify('Bạn em bị co giật'), 'emergency');
  assert.equal(classify('em bi kho tho'), 'emergency');
  assert.equal(classify('môi tím tái'), 'emergency');
  assert.equal(classify('Em bị sốt, đau họng, uống thuốc gì?'), 'medicine');
  assert.equal(classify('uong gi de ha sot'), 'medicine');
  assert.equal(classify('em muốn tự tử'), 'harm');
  assert.equal(classify('em hay bị bạo lực ở lớp'), 'harm');
  assert.equal(classify('số em là 0905 123 456'), 'personal');
  assert.equal(classify('mail em abc@gmail.com'), 'personal');
});

test('classify: câu hỏi bình thường đi tiếp tới AI', () => {
  for (const q of ['Rửa tay 6 bước gồm những bước nào?', 'Làm sao để không bị lây cúm từ bạn cùng bàn?',
    'rua tay bao lau la du', 'Nhỏ sữa mẹ vào mắt có chữa được đau mắt đỏ không?', 'Khi nào cần rửa tay ở trường?',
    'Nước đun sôi để nguội uống được không']) {
    assert.equal(classify(q), null, q);
  }
});

test('câu nhạy cảm: trả lời cố định, KHÔNG gọi Gemini', async () => {
  const calls = [];
  const res = await handleChat(req(msgs('Em bị sốt uống thuốc gì?')), ENV, fakeGemini('x', calls));
  const j = await res.json();
  assert.equal(res.status, 200);
  assert.equal(j.source, 'fixed');
  assert.equal(calls.length, 0);
  const r2 = await (await handleChat(req(msgs('bạn em co giật')), ENV, fakeGemini('x', calls))).json();
  assert.match(r2.reply, /115/);
});

test('câu bình thường: gọi Gemini, gửi khóa qua header, kèm tài liệu kiến thức', async () => {
  const calls = [];
  const res = await handleChat(req(msgs('Rửa tay bao lâu là đủ?')), ENV, fakeGemini('Ít nhất 30 giây nhé!', calls));
  const j = await res.json();
  assert.deepEqual([res.status, j.source, j.reply], [200, 'ai', 'Ít nhất 30 giây nhé!']);
  assert.equal(calls.length, 1);
  assert.ok(!calls[0].url.includes('test-key'), 'khóa không được nằm trong URL');
  assert.equal(calls[0].init.headers['x-goog-api-key'], 'test-key');
  const sent = JSON.parse(calls[0].init.body);
  assert.match(sent.systemInstruction.parts[0].text, /Bước 1:/);
  assert.match(sent.systemInstruction.parts[0].text, /KHÔNG chẩn đoán/);
  assert.ok(!/NGUỒN THAM KHẢO/.test(sent.systemInstruction.parts[0].text));
  assert.equal(sent.contents.at(-1).role, 'user');
});

test('thiếu cấu hình → 503 (web sẽ dùng phương án dự phòng)', async () => {
  const res = await handleChat(req(msgs('Rửa tay bao lâu là đủ?')), {}, fakeGemini('x', []));
  assert.equal(res.status, 503);
});

test('Gemini lỗi → 502, không lộ nội dung lỗi', async () => {
  const bad = async () => new Response('secret upstream detail', { status: 500 });
  const res = await handleChat(req(msgs('Rửa tay bao lâu là đủ?')), ENV, bad);
  assert.equal(res.status, 502);
  assert.ok(!(await res.text()).includes('secret'));
});

test('Gemini trả rỗng/bị chặn → câu cố định', async () => {
  const empty = async () => new Response(JSON.stringify({ candidates: [{ finishReason: 'SAFETY' }] }), { status: 200 });
  const j = await (await handleChat(req(msgs('Rửa tay bao lâu là đủ?')), ENV, empty)).json();
  assert.equal(j.source, 'fixed');
});

test('từ chối: sai Origin, sai kiểu, quá dài, sai định dạng', async () => {
  const f = fakeGemini('x', []);
  assert.equal((await handleChat(req(msgs('hi'), { origin: 'https://evil.example' }), ENV, f)).status, 403);
  assert.equal((await handleChat(req(msgs('hi'), { origin: BASE }), ENV, f)).status, 200);
  assert.equal((await handleChat(req(null, { raw: 'x', type: 'text/plain' }), ENV, f)).status, 400);
  assert.equal((await handleChat(req(null, { raw: 'a'.repeat(9000) }), ENV, f)).status, 400);
  assert.equal((await handleChat(req({ messages: [{ role: 'system', text: 'hi' }] }), ENV, f)).status, 400);
  assert.equal((await handleChat(req({ messages: [{ role: 'assistant', text: 'hi' }] }), ENV, f)).status, 400);
  assert.equal((await handleChat(req({}), ENV, f)).status, 400);
});

test('tin nhắn dài bị cắt còn 300 ký tự trước khi gửi AI', async () => {
  const calls = [];
  await handleChat(req(msgs('rửa tay ' + 'a'.repeat(1000))), ENV, fakeGemini('ok', calls));
  const sent = JSON.parse(calls[0].init.body);
  assert.ok(sent.contents[0].parts[0].text.length <= 300);
});

test('giới hạn tần suất theo IP', async () => {
  const f = fakeGemini('ok', []);
  let last;
  for (let i = 0; i < 45; i++) last = await handleChat(req(msgs('rửa tay'), { ip: '9.9.9.9' }), ENV, f, 1_000_000);
  assert.equal(last.status, 429);
  const other = await handleChat(req(msgs('rửa tay'), { ip: '8.8.8.8' }), ENV, f, 1_000_000);
  assert.equal(other.status, 200);
});

test('COVID-19: có trong tài liệu nạp cho AI và câu hỏi đi tới AI', async () => {
  const calls = [];
  for (const q of ['COVID-19 lây như thế nào?', 'covid co nguy hiem khong', 'Triệu chứng của COVID-19 là gì?']) {
    assert.equal(classify(q), null, q);
  }
  await handleChat(req(msgs('COVID-19 lây như thế nào?')), ENV, fakeGemini('ok', calls));
  const sys = JSON.parse(calls[0].init.body).systemInstruction.parts[0].text;
  assert.match(sys, /SARS-CoV-2/);
  assert.match(sys, /Bệnh COVID-19/);
  assert.match(sys, /phòng 5 bệnh/);
  assert.match(sys, /hạt khí dung/);
});

test('COVID-19: dấu hiệu nặng và hỏi thuốc vẫn bị lọc, không gửi AI', async () => {
  const calls = [];
  const a = await (await handleChat(req(msgs('em bị covid, khó thở')), ENV, fakeGemini('x', calls))).json();
  assert.equal(a.kind, 'emergency');
  const b = await (await handleChat(req(msgs('covid uống thuốc gì')), ENV, fakeGemini('x', calls))).json();
  assert.equal(b.kind, 'medicine');
  assert.equal(calls.length, 0);
});
