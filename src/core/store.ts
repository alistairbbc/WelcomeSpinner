import { DEFAULT_PRIZES, deserialize, serialize, type Settings } from './settings'

export const STORAGE_KEY = 'welcome-spinner/v1'

export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

function defaults(): Required<Settings> {
  return { prizes: DEFAULT_PRIZES.map((p) => ({ ...p })), history: [] }
}

/** Persists prizes and history. Never throws; falls back to defaults and in-memory data. */
export class SettingsStore {
  private current: Required<Settings> = defaults()

  constructor(
    private readonly storage: StorageLike | null = SettingsStore.defaultStorage(),
    private readonly onWarning: (message: string) => void = () => {},
  ) {}

  private static defaultStorage(): StorageLike | null {
    try {
      return typeof localStorage === 'undefined' ? null : localStorage
    } catch {
      return null
    }
  }

  load(): Required<Settings> {
    let raw: string | null = null
    try {
      raw = this.storage?.getItem(STORAGE_KEY) ?? null
    } catch {
      raw = null
    }
    if (raw === null) {
      this.current = defaults()
    } else {
      const result = deserialize(raw)
      this.current = result.ok
        ? { prizes: result.value.prizes, history: result.value.history ?? [] }
        : defaults()
    }
    return this.get()
  }

  get(): Required<Settings> {
    return { prizes: this.current.prizes, history: this.current.history }
  }

  save(next: Settings): boolean {
    this.current = {
      prizes: next.prizes,
      history: next.history ?? this.current.history,
    }
    try {
      if (!this.storage) throw new Error('no storage')
      this.storage.setItem(STORAGE_KEY, serialize(this.current))
      return true
    } catch {
      this.onWarning('Settings could not be saved. They will be lost when the page closes.')
      return false
    }
  }
}
