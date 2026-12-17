import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db/db'
import { getSettings, listLive } from './db/repo'
import type { Kind, RecordOf, Settings } from './db/models'

export const useSettings = (): Settings | undefined => useLiveQuery(() => getSettings(), [])
export const useLive = <K extends Kind>(kind: K): RecordOf[K][] | undefined => useLiveQuery(() => listLive(kind), [kind])
export const useDevice = () => useLiveQuery(() => db.device_metadata.get('device'), [])
