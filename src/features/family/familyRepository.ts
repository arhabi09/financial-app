import {
  Timestamp, collection, doc, onSnapshot, orderBy, query, runTransaction, serverTimestamp,
  type Firestore, type Query, type DocumentData,
} from 'firebase/firestore'

export type MemberRole = 'owner' | 'editor' | 'viewer'
export type InviteRole = Exclude<MemberRole, 'owner'>
export type SourceKind = 'spending' | 'savings'
export interface FamilyLink { id: string; name: string }
export interface FamilyMember { id: string; email: string; role: MemberRole }
export interface FamilySource { id: string; name: string; kind: SourceKind; balance: number }
export interface Invite {
  id: string
  email: string
  role: InviteRole
  expiresAt: Timestamp
  usedBy: string | null
  groupName: string
  createdAt: Timestamp
}
export interface EntryInput {
  type: 'income' | 'expense' | 'transfer'
  amount: number
  fromId: string
  toId: string
  note: string
}
export interface FamilyEntry extends EntryInput {
  id: string
  actorEmail: string
  createdAt: Timestamp
}

export class FamilyError extends Error {
  readonly code: 'invalid-invite' | 'verify-email' | 'invalid-entry' | 'insufficient' | 'source-unavailable'

  constructor(code: FamilyError['code']) {
    super(code)
    this.code = code
  }
}

async function emailKey(email: string) {
  const encoded = new TextEncoder().encode(email.toLowerCase())
  const digest = await crypto.subtle.digest('SHA-256', encoded)
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
}

function listen<T>(ref: Query<DocumentData>, next: (items: T[] | null) => void, fail: (error: Error) => void) {
  return onSnapshot(ref, { includeMetadataChanges: true }, snapshot => {
    // Shared permissions must be confirmed by the server before displaying cached group data.
    if (snapshot.metadata.fromCache) return next(null)
    if (snapshot.metadata.hasPendingWrites) return
    next(snapshot.docs.map(item => ({ ...item.data(), id: item.id }) as T))
  }, fail)
}

export function createFamilyRepository(db: Firestore, user: { uid: string; email: string }) {
  const group = (id: string) => doc(db, 'families', id)
  const links = (uid: string) => collection(db, 'users', uid, 'familyLinks')
  const members = (id: string) => collection(group(id), 'members')
  const sources = (id: string) => collection(group(id), 'sources')
  const entries = (id: string) => collection(group(id), 'entries')
  const invites = (id: string) => collection(group(id), 'invites')

  return {
    watchLinks: (next: (items: FamilyLink[] | null) => void, fail: (error: Error) => void) => listen(links(user.uid), next, fail),
    watchMembers: (id: string, next: (items: FamilyMember[] | null) => void, fail: (error: Error) => void) => listen(members(id), next, fail),
    watchSources: (id: string, next: (items: FamilySource[] | null) => void, fail: (error: Error) => void) => listen(sources(id), next, fail),
    watchEntries: (id: string, next: (items: FamilyEntry[] | null) => void, fail: (error: Error) => void) =>
      listen(query(entries(id), orderBy('createdAt', 'desc')), next, fail),
    watchInvites: (id: string, next: (items: Invite[] | null) => void, fail: (error: Error) => void) => listen(invites(id), next, fail),

    async createGroup(name: string) {
      const ref = doc(collection(db, 'families'))
      await runTransaction(db, async tx => {
        tx.set(ref, { name, ownerUid: user.uid })
        tx.set(doc(members(ref.id), user.uid), { email: user.email, role: 'owner', inviteId: null })
        tx.set(doc(links(user.uid), ref.id), { name })
      })
      return ref.id
    },

    async invite(id: string, email: string, role: InviteRole) {
      const ref = doc(invites(id), crypto.randomUUID())
      await runTransaction(db, async tx => {
        const family = (await tx.get(group(id))).data()
        if (!family) throw new FamilyError('invalid-entry')
        tx.set(ref, {
          email: email.trim().toLowerCase(), role, usedBy: null, groupName: family.name,
          expiresAt: Timestamp.fromMillis(Date.now() + 7 * 86_400_000), createdAt: serverTimestamp(),
        })
      })
      return `${id}/${ref.id}`
    },

    async join(code: string) {
      const [id, token, ...extra] = code.trim().split('/')
      if (extra.length || !id || !/^[A-Za-z0-9]{20}$/.test(id) ||
        !token || !/^[a-f0-9-]{36}$/.test(token)) throw new FamilyError('invalid-invite')
      try {
        await runTransaction(db, async tx => {
          const inviteRef = doc(invites(id), token)
          const invitation = (await tx.get(inviteRef)).data() as Invite | undefined
          if (!invitation || invitation.usedBy || invitation.expiresAt.toMillis() <= Date.now()) {
            throw new FamilyError('invalid-invite')
          }
          // The family name in the private link comes from the invitation.
          const { groupName } = invitation
          tx.update(inviteRef, { usedBy: user.uid })
          tx.set(doc(members(id), user.uid), { email: user.email, role: invitation.role, inviteId: token })
          tx.set(doc(links(user.uid), id), { name: groupName })
        })
      } catch (error) {
        if (error && typeof error === 'object' && 'code' in error && error.code === 'permission-denied') {
          throw new FamilyError('invalid-invite')
        }
        throw error
      }
      return id
    },

    changeRole(id: string, uid: string, role: InviteRole) {
      return runTransaction(db, async tx => { tx.update(doc(members(id), uid), { role }) })
    },

    removeMember(id: string, uid: string) {
      return runTransaction(db, async tx => {
        const memberRef = doc(members(id), uid)
        const member = (await tx.get(memberRef)).data() as FamilyMember | undefined
        if (!member) throw new FamilyError('invalid-entry')
        const key = await emailKey(member.email)
        tx.set(doc(group(id), 'revocations', key), { uid, revokedAt: serverTimestamp() })
        tx.delete(memberRef)
        tx.delete(doc(links(uid), id))
      })
    },

    revokeInvite(id: string, token: string) {
      return runTransaction(db, async tx => { tx.delete(doc(invites(id), token)) })
    },

    async createSource(id: string, name: string, kind: SourceKind, balance: number) {
      const ref = doc(sources(id))
      await runTransaction(db, async tx => { tx.set(ref, { name, kind, balance, lastEntry: null }) })
      return ref.id
    },

    async record(id: string, input: EntryInput) {
      const { fromId, toId, type, amount } = input
      if (!Number.isSafeInteger(amount) || amount <= 0 ||
        (type === 'income' && (fromId || !toId)) ||
        (type === 'expense' && (!fromId || toId)) ||
        (type === 'transfer' && (!fromId || !toId || fromId === toId))) {
        throw new FamilyError('invalid-entry')
      }
      const entry = doc(entries(id))
      await runTransaction(db, async tx => {
        const changes = await Promise.all([
          ...(fromId ? [{ ref: doc(sources(id), fromId), delta: -amount }] : []),
          ...(toId ? [{ ref: doc(sources(id), toId), delta: amount }] : []),
        ].map(async ({ ref, delta }) => {
          const source = (await tx.get(ref)).data() as FamilySource | undefined
          if (!source) throw new FamilyError('source-unavailable')
          const balance = source.balance + delta
          if (balance < 0) throw new FamilyError('insufficient')
          if (!Number.isSafeInteger(balance)) throw new FamilyError('invalid-entry')
          return { ref, balance }
        }))
        tx.set(entry, { ...input, actorUid: user.uid, actorEmail: user.email, createdAt: serverTimestamp() })
        for (const { ref, balance } of changes) tx.update(ref, { balance, lastEntry: entry.id })
      })
    },
  }
}

export type FamilyRepository = ReturnType<typeof createFamilyRepository>
