import { homedir } from 'node:os'
import { join } from 'node:path'
import { existsSync } from 'node:fs'

export function resolveAntigravityCli() {
  if (process.env.JARVIS_AGY_EXECUTABLE) return process.env.JARVIS_AGY_EXECUTABLE
  const candidates = process.platform === 'win32'
    ? [join(homedir(), 'AppData', 'Local', 'agy', 'bin', 'agy.exe')]
    : [join(homedir(), '.local', 'bin', 'agy'), '/usr/local/bin/agy']
  return candidates.find(existsSync) ?? 'agy'
}
export const CLI = resolveAntigravityCli()

