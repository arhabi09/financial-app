import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { doc, getDoc, serverTimestamp, setDoc, Timestamp, updateDoc, writeBatch, type Firestore } from 'firebase/firestore'
import { readFileSync } from 'node:fs'
import { createFamilyRepository } from '@/features/family/familyRepository'

let env: RulesTestEnvironment
const email = (name: string) => `${name}@example.com`
const db = (name: string, verified = true) => env.authenticatedContext(name, { email: email(name), email_verified: verified }).firestore()
const repo = (name: string, verified = true) => createFamilyRepository(db(name, verified) as unknown as Firestore, { uid: name, email: email(name) })

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-financial-app',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  })
})
afterAll(() => env.cleanup())
beforeEach(() => env.clearFirestore())

test('invites are single-use and restricted to the verified recipient; removal revokes access', async () => {
  const owner = repo('owner')
  const group = await owner.createGroup('Belanja Keluarga')
  const invite = await owner.invite(group, email('editor'), 'editor')
  const [familyId, token] = invite.split('/')
  await assertFails(getDoc(doc(db('editor', false), 'families', familyId, 'invites', token)))
  await assertFails(getDoc(doc(db('stranger'), 'families', familyId, 'invites', token)))
  await assertSucceeds(repo('editor').join(invite))
  await expect(repo('editor').join(invite)).rejects.toThrow('invalid-invite')
  await assertSucceeds(getDoc(doc(db('editor'), 'families', group)))
  await assertFails(getDoc(doc(db('stranger'), 'families', group)))
  await assertFails(getDoc(doc(db('editor'), 'users/owner')))
  const stale = await owner.invite(group, email('editor'), 'editor')
  await owner.removeMember(group, 'editor')
  await assertFails(getDoc(doc(db('editor'), 'families', group)))
  await expect(repo('editor').join(stale)).rejects.toThrow('invalid-invite')
  await assertSucceeds(repo('editor').join(await owner.invite(group, email('editor'), 'viewer')))
})

test('source balances and history update atomically, with viewer and overdraft protection', async () => {
  const owner = repo('owner')
  const group = await owner.createGroup('Keluarga')
  const cash = await owner.createSource(group, 'Cash belanja', 'spending', 100000)
  const savings = await owner.createSource(group, 'Tabungan', 'savings', 0)
  await repo('editor').join(await owner.invite(group, email('editor'), 'editor'))
  await repo('viewer').join(await owner.invite(group, email('viewer'), 'viewer'))

  const entry = { type: 'transfer' as const, fromId: cash, toId: savings, amount: 30000, note: '' }
  await assertFails(repo('viewer').record(group, entry))
  await repo('editor').record(group, entry)
  const editor = db('editor')
  expect((await getDoc(doc(editor, 'families', group, 'sources', cash))).data()?.balance).toBe(70000)
  expect((await getDoc(doc(editor, 'families', group, 'sources', savings))).data()?.balance).toBe(30000)
  await assertFails(updateDoc(doc(editor, 'families', group, 'sources', cash), { balance: 99000 }))

  const expense = { type: 'expense' as const, fromId: cash, toId: '', amount: 50000, note: '' }
  const results = await Promise.allSettled([owner.record(group, expense), repo('editor').record(group, expense)])
  expect(results.map(item => item.status).sort()).toEqual(['fulfilled', 'rejected'])
  expect((await getDoc(doc(editor, 'families', group, 'sources', cash))).data()?.balance).toBe(20000)

  const rogue = writeBatch(editor)
  rogue.set(doc(editor, 'families', group, 'entries', 'rogue'), { ...entry, actorUid: 'editor', actorEmail: email('editor'), createdAt: serverTimestamp() })
  await assertFails(rogue.commit())
})

test('an editor cannot grant membership or make up a family link', async () => {
  const owner = repo('owner')
  const group = await owner.createGroup('Keluarga')
  await repo('editor').join(await owner.invite(group, email('editor'), 'editor'))
  const stranger = db('stranger')
  await assertFails(setDoc(doc(stranger, 'users/stranger/familyLinks', group), { name: 'Keluarga' }))
  await assertFails(updateDoc(doc(db('editor'), 'families', group, 'members', 'editor'), { role: 'owner' }))
})


test('expired and cancelled invitations cannot be used', async () => {
  const owner = repo('owner')
  const group = await owner.createGroup('Keluarga')
  const cancelled = await owner.invite(group, email('guest'), 'viewer')
  await owner.revokeInvite(group, cancelled.split('/')[1])
  await expect(repo('guest').join(cancelled)).rejects.toThrow()
  const expired = await owner.invite(group, email('guest'), 'viewer')
  await env.withSecurityRulesDisabled(context => updateDoc(
    doc(context.firestore(), 'families', group, 'invites', expired.split('/')[1]),
    { expiresAt: Timestamp.fromMillis(1000) },
  ))
  await expect(repo('guest').join(expired)).rejects.toThrow('invalid-invite')
})


test('a family cannot be created without the owner membership and discovery link', async () => {
  await assertFails(setDoc(doc(db('owner'), 'families/incomplete'), { ownerUid: 'owner', name: 'Incomplete' }))
})
