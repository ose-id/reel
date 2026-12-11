/**
 * Parser untuk output `-progress pipe:1`: baris `key=value`, satu blok per update,
 * diakhiri `progress=continue` atau `progress=end`.
 */
export class ProgressParser {
  private buffer = ''

  constructor(
    private readonly durationSec: number,
    private readonly onProgress: (fraction: number) => void,
  ) {}

  push(chunk: string): void {
    this.buffer += chunk
    const lines = this.buffer.split(/\r?\n/)
    this.buffer = lines.pop() ?? ''
    for (const line of lines) this.handleLine(line.trim())
  }

  private handleLine(line: string): void {
    const eq = line.indexOf('=')
    if (eq === -1) return
    const key = line.slice(0, eq)
    const value = line.slice(eq + 1)

    if (key === 'progress' && value === 'end') {
      this.onProgress(1)
      return
    }
    // Meski namanya "ms", out_time_ms dari ffmpeg sebenarnya dalam mikrodetik.
    if (key !== 'out_time_ms' || this.durationSec <= 0) return
    const micros = Number(value)
    if (!Number.isFinite(micros) || micros < 0) return
    this.onProgress(Math.min(1, micros / 1_000_000 / this.durationSec))
  }
}
