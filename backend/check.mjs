import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Miniflare, Response, convertV4MiniflareOptions } from 'miniflare'
import { generateKeyPair, exportJWK, SignJWT } from 'jose'

const { privateKey, publicKey } = await generateKeyPair('RS256')
const jwk = { ...(await exportJWK(publicKey)), kid: 'test', alg: 'RS256' }
const config = JSON.parse(readFileSync('wrangler.jsonc', 'utf8'))

async function sign(sub, claims = {}, key = privateKey) {
  const now = Math.floor(Date.now() / 1000)
  return new SignJWT({
    sub,
    iat: now,
    auth_time: now,
    exp: now + 300,
    aud: 'financial-app-61bf2',
    iss: 'https://securetoken.google.com/financial-app-61bf2',
    ...claims,
  })
    .setProtectedHeader({ kid: 'test', alg: 'RS256' })
    .sign(key)
}

const jpeg = Buffer.from('ffd8ffe0ffd9', 'hex')
const wav = Buffer.from(
  '524946462600000057415645666d74201000000001000100803e0000007d00000200100064617461020000000000',
  'hex',
)

async function fixture(t, overrides = {}, upstreamStatus = 200) {
  const calls = []
  const api = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      scriptPath: 'dist/api.js',
      compatibilityDate: config.compatibility_date,
      compatibilityFlags: config.compatibility_flags,
      d1Databases: ['DB'],
      bindings: {
        ...config.vars,
        GEMINI_ENABLED: 'true',
        GEMINI_API_KEY: 'fake',
        GEMINI_ALLOWED_UIDS: 'one,two',
        GEMINI_DAILY_PER_USER: '1',
        ...overrides,
      },
      outboundService: async (req) => {
        if (
          req.url ===
          'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'
        )
          return Response.json({ keys: [jwk] })
        if (!req.url.endsWith('/gemini-3.5-flash-lite:generateContent'))
          throw Error('Unexpected upstream')
        calls.push({ headers: Object.fromEntries(req.headers), body: await req.text() })
        if (upstreamStatus !== 200) return new Response('private details', { status: upstreamStatus })
        const text = JSON.stringify({
          merchant: 'coffee',
          amountIdr: 20000,
          text: 'kopi 20000',
          extra: 'discard',
        })
        return Response.json({ candidates: [{ content: { parts: [{ text }] } }] })
      },
    }),
  )
  t.after(() => api.dispose())
  const db = await api.getD1Database('DB')
  await db.prepare(readFileSync('migrations/0001_quota.sql', 'utf8')).run()
  async function post(token, path = 'voice', body = wav, fields = 'amountIdr') {
    const headers = { 'Content-Type': path === 'text' ? 'text/plain' : path === 'voice' ? 'audio/wav' : 'image/jpeg', 'X-Fields': fields }
    if (token)
      headers.Authorization =
        'Bearer ' + (['one', 'two', 'stranger'].includes(token) ? await sign(token) : token)
    return api.dispatchFetch('https://example.org/' + path, { method: 'POST', headers, body })
  }
  return { post, calls, api }
}

test('requires verified family membership before any Gemini call', async (t) => {
  const { post, calls } = await fixture(t)
  assert.equal((await post()).status, 401)
  assert.equal((await post('invalid')).status, 401)
  for (const claims of [
    { exp: 1 },
    { aud: 'other' },
    { iss: 'other' },
    { auth_time: Date.now() },
    { iat: Date.now() },
  ])
    assert.equal((await post(await sign('one', claims))).status, 401)
  const rogue = await generateKeyPair('RS256')
  assert.equal((await post(await sign('one', {}, rogue.privateKey))).status, 401)
  assert.equal((await post('stranger')).status, 403)
  assert.equal(calls.length, 0)
})

test('rejects invalid media and arbitrary fields without consuming quota', async (t) => {
  const { post, calls } = await fixture(t)
  assert.equal((await post('one', 'voice', jpeg)).status, 400)
  assert.equal((await post('one', 'voice', Buffer.alloc(640045))).status, 413)
  assert.equal((await post('one', 'receipt', jpeg, 'prompt')).status, 400)
  assert.equal(calls.length, 0)
  assert.deepEqual(await (await post('one', 'receipt', jpeg)).json(), { amountIdr: 20000 })
  assert.deepEqual(
    Object.keys(JSON.parse(calls[0].body).generationConfig.responseJsonSchema.properties),
    ['amountIdr'],
  )
})

test('forwards only the recording and fixed prompt, enforcing account quota', async (t) => {
  const { post, calls } = await fixture(t)
  assert.deepEqual(await (await post('one')).json(), { text: 'kopi 20000', amountIdr: 20000 })
  assert.equal((await post('one')).status, 429)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].headers.authorization, undefined)
  assert.deepEqual(JSON.parse(calls[0].body).contents[0].parts[1].inlineData, {
    mimeType: 'audio/wav',
    data: wav.toString('base64'),
  })
})

test('concurrent requests share one family quota across accounts', async (t) => {
  const { post, calls } = await fixture(t, { GEMINI_DAILY_PER_USER: '2', GEMINI_DAILY_TOTAL: '1' })
  const responses = await Promise.all([post('one'), post('two')])
  assert.deepEqual(responses.map((r) => r.status).sort(), [200, 429])
  assert.equal(calls.length, 1)
})

test('missing configuration fails closed', async (t) => {
  const { post, calls } = await fixture(t, { GEMINI_ALLOWED_UIDS: '' })
  assert.equal((await post('one')).status, 503)
  assert.equal(calls.length, 0)
})

test('handles a full 20 second WAV and maximum size receipt', async (t) => {
  const { post, calls } = await fixture(t)
  const clip = Buffer.alloc(640044)
  wav.copy(clip)
  clip.writeUInt32LE(clip.length - 8, 4)
  clip.writeUInt32LE(clip.length - 44, 40)
  const image = Buffer.alloc(4194304)
  image.writeUInt16BE(0xffd8, 0)
  image.writeUInt16BE(0xffd9, image.length - 2)
  assert.equal((await post('one', 'voice', clip)).status, 200)
  assert.equal((await post('two', 'receipt', image)).status, 200)
  assert.equal(calls.length, 2)
  assert.equal(calls[0].headers['x-goog-api-key'], 'fake')
})

test('propagates Gemini rate limits without leaking the provider response', async (t) => {
  const { post } = await fixture(t, {}, 429)
  const response = await post('one')
  assert.equal(response.status, 429)
  assert.deepEqual(await response.json(), {})
})

test('health checks do not require credentials or invoke Gemini', async (t) => {
  const { api, calls } = await fixture(t, { GEMINI_API_KEY: '' })
  assert.equal((await api.dispatchFetch('http://example.org/voice', { method: 'POST' })).status, 403)
  const response = await api.dispatchFetch('https://example.org/health')
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { status: 'ok' })
  assert.equal(calls.length, 0)
})

test('disabled switch blocks both routes with populated secrets and spends no quota', async (t) => {
  const { post, calls, api } = await fixture(t, { GEMINI_ENABLED: 'false' })
  for (const [route, media] of [['voice', wav], ['receipt', jpeg]]) {
    const response = await post('one', route, media)
    assert.equal(response.status, 503)
    assert.deepEqual(await response.json(), { code: 'AI_DISABLED' })
  }
  const db = await api.getD1Database('DB')
  assert.equal(await db.prepare('SELECT count(*) AS n FROM usage').first('n'), 0)
  assert.equal(calls.length, 0)
})

test('typed transaction shares quota and never becomes an arbitrary prompt', async t => {
  const { post, calls } = await fixture(t)
  assert.equal((await post('one', 'text', ' '.repeat(5))).status, 400)
  assert.equal((await post('one', 'text', 'x'.repeat(501))).status, 400)
  assert.equal((await post('one', 'text', 'kopi 20rb')).status, 200)
  assert.equal((await post('one')).status, 429)
  assert.deepEqual(JSON.parse(calls[0].body).contents[0].parts[1], {text:'kopi 20rb'})
})
