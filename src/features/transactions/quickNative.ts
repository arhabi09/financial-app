import { registerPlugin, type PluginListenerHandle } from '@capacitor/core'

export type Shortcut = 'income' | 'expense' | 'scan'
export const quickNative = registerPlugin<{
  take(): Promise<{ action?: Shortcut }>
  addListener(event: 'shortcut' | 'ready', listener: () => void): Promise<PluginListenerHandle>
  widget(options: { total?: string; date?: string; english?: boolean }): Promise<void>
  listen(): Promise<{ text?: string }>
  systemVoice(): Promise<{ text?: string }>
  microphoneSettings(): Promise<void>
  stop(options: { cancel: boolean }): Promise<void>
}>('QuickEntry')
