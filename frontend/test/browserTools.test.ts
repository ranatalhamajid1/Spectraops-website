import assert from 'node:assert/strict'
import { test } from 'node:test'
import { convertBase64, decodeJwt, hashText, readEmailHeaders, scoreCvss } from '../src/lib/browserTools.ts'
import { cutsFor, keyOutline } from '../src/lib/lock.ts'

test('CVSS scores match the published examples', () => {
  for (const [vector, score] of [
    ['AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H', 9.8],
    ['AV:N/AC:L/PR:N/UI:N/S:C/C:H/I:H/A:H', 10],
    ['CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:C/C:L/I:L/A:N', 6.1],
    ['AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N', 7.5],
    ['AV:L/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:H', 7.8],
    ['AV:N/AC:L/PR:N/UI:N/S:U/C:N/I:N/A:N', 0],
  ] as const) assert.equal(scoreCvss(vector), score, vector)
  assert.throws(() => scoreCvss('AV:N/AC:L'), /missing or wrong/)
  assert.throws(() => scoreCvss('AV:X/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H'), /AV part/)
})

test('text in any language survives Base64', () => {
  const encoded = convertBase64('سلام 👋', 'encode').rows[0].value
  assert.equal(convertBase64(encoded, 'decode').rows[0].value, 'سلام 👋')
  assert.throws(() => convertBase64('%%%', 'decode'), /isn’t Base64/)
})

test('fingerprints match the standard test value', async () => {
  assert.equal((await hashText('abc')).rows[0].value, 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
})

const token = (header: object, payload: object) => [header, payload].map((part) => Buffer.from(JSON.stringify(part)).toString('base64url')).join('.') + '.x'

test('tokens that are unsigned, endless or expired are pointed out', () => {
  assert.match(decodeJwt(token({ alg: 'none' }, { exp: 9e9 })).message, /isn’t signed/)
  assert.match(decodeJwt(token({ alg: 'HS256' }, {})).message, /never runs out/)
  assert.match(decodeJwt(token({ alg: 'HS256' }, { exp: 100 })).message, /has run out/)
  assert.match(decodeJwt(token({ alg: 'HS256' }, { exp: 100 }), 50_000).message, /hasn’t run out/)
  assert.throws(() => decodeJwt('hello'), /three parts/)
})

test('only the newest authentication result counts', () => {
  const forged = 'Authentication-Results: mx.example; spf=fail; dmarc=fail\nAuthentication-Results: evil.example; dmarc=pass\nFrom: a@b.example'
  assert.equal(readEmailHeaders(forged).verdict, 'bad')
  assert.throws(() => readEmailHeaders('hello'), /couldn’t find any email headers/)
})

test('every service gets its own key, and always the same one', () => {
  const names = ['cybersecurity', 'ai-security', 'web-development', 'business-formation', 'tax-compliance', 'ecommerce-compliance', 'readytitles']
  const keys = names.map((name) => cutsFor(name, 7))
  assert.equal(new Set(keys.map(String)).size, names.length)
  assert.deepEqual(cutsFor('cybersecurity', 7), keys[0])
  for (const key of keys) {
    assert.ok(key.every((cut, i) => cut >= 0 && cut <= 1 && cut !== key[i - 1]))
    assert.doesNotMatch(keyOutline(key), /NaN|undefined/)
  }
})
