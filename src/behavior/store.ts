export type Severity = 'mild' | 'moderate' | 'severe'

export type Child = {
  id: string
  name: string
  basics: string
  family: string
  relation: string
  unusual: string
  concerns: string
  speaks: boolean | null
  calmImage: Blob | null
  calmImages: Blob[]
}

export type Episode = {
  id: string
  childId: string
  kind: string
  created: number
  video: Blob
  videoSec: number | null
  observation: string
  antecedent: string
  context: string
  place: string
  people: string
  activity: string
  signs: string
  recovery: string
  outcome: string
  behavior: string
  beforeSigns: string
  consequence: string
  count: number | null
  durationTotalSec: number | null
  watchMin: number | null
  ratePerHour: number | null
  intervalSec: number | null
  intervalPercent: number | null
  severity: Severity | null
  blocked: boolean
  reminder: string
  cause: string
  advice: string
  audio: Blob | null
  nowPlan: string
}

function newId(): string {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

const DB_NAME = 'julius-behavior'
const CHILDREN = 'children'
const EPISODES = 'episodes'

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(CHILDREN)) db.createObjectStore(CHILDREN, { keyPath: 'id' })
      if (!db.objectStoreNames.contains(EPISODES)) db.createObjectStore(EPISODES, { keyPath: 'id' })
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('開唔到紀錄'))
  })
}

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('讀寫失敗'))
  })
}

function normalizeChild(row: Child): Child {
  return {
    id: row.id,
    name: row.name,
    basics: row.basics ?? '',
    family: row.family ?? '',
    relation: row.relation ?? '',
    unusual: row.unusual ?? '',
    concerns: row.concerns ?? '',
    speaks: row.speaks === true ? true : row.speaks === false ? false : null,
    calmImage: calmBlobs(row)[0] ?? null,
    calmImages: calmBlobs(row),
  }
}

export function calmBlobs(row: { calmImage?: Blob | null; calmImages?: Blob[] } | null | undefined): Blob[] {
  if (Array.isArray(row?.calmImages)) return row.calmImages.filter((item): item is Blob => item instanceof Blob).slice(0, 4)
  return row?.calmImage instanceof Blob ? [row.calmImage] : []
}

function normalizeEpisode(row: Episode): Episode {
  return {
    ...row,
    context: row.context ?? '',
    place: row.place ?? '',
    people: row.people ?? '',
    activity: row.activity ?? '',
    signs: row.signs ?? '',
    recovery: row.recovery ?? '',
    outcome: row.outcome ?? '',
    beforeSigns: row.beforeSigns ?? '',
    nowPlan: row.nowPlan ?? '',
    advice: row.advice ?? '',
    cause: row.cause ?? '',
    audio: row.audio instanceof Blob ? row.audio : null,
  }
}

export async function listChildren(): Promise<Child[]> {
  const db = await openDb()
  try {
    const rows = await request(db.transaction(CHILDREN, 'readonly').objectStore(CHILDREN).getAll() as IDBRequest<Child[]>)
    return rows.map(normalizeChild).sort((a, b) => a.name.localeCompare(b.name, 'zh-HK'))
  } finally {
    db.close()
  }
}

export async function addChild(input: Omit<Child, 'id'>): Promise<Child> {
  const db = await openDb()
  const row = normalizeChild({ ...input, id: newId(), name: input.name.trim() })
  try {
    await request(db.transaction(CHILDREN, 'readwrite').objectStore(CHILDREN).add(row))
    return row
  } finally {
    db.close()
  }
}

export async function updateChild(input: Child): Promise<Child> {
  const db = await openDb()
  const row = normalizeChild({ ...input, name: input.name.trim() })
  try {
    await request(db.transaction(CHILDREN, 'readwrite').objectStore(CHILDREN).put(row))
    return row
  } finally {
    db.close()
  }
}

export async function listEpisodes(childId: string): Promise<Episode[]> {
  const db = await openDb()
  try {
    const rows = await request(db.transaction(EPISODES, 'readonly').objectStore(EPISODES).getAll() as IDBRequest<Episode[]>)
    return rows.filter((row) => row.childId === childId).map(normalizeEpisode).sort((a, b) => b.created - a.created)
  } finally {
    db.close()
  }
}

export async function saveEpisode(input: Omit<Episode, 'id' | 'created'> & { created?: number }): Promise<Episode> {
  const db = await openDb()
  const row: Episode = { ...input, id: newId(), created: input.created ?? Date.now() }
  try {
    await request(db.transaction(EPISODES, 'readwrite').objectStore(EPISODES).add(row))
    return row
  } finally {
    db.close()
  }
}

export async function deleteEpisode(id: string): Promise<void> {
  const db = await openDb()
  try {
    await request(db.transaction(EPISODES, 'readwrite').objectStore(EPISODES).delete(id))
  } finally {
    db.close()
  }
}
