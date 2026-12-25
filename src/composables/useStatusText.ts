import { AUDIO_FORMAT_INFO, loudnessLabel } from '@domain/audio'
import type { ConvertOptions } from '@domain/types'
import { EDITING_PROFILES, isEditingFormat, screenSize } from '@domain/video'
import { computed, type Ref } from 'vue'
import { t } from '../i18n'
import { formatEta } from '../utils/format'

interface StatusSources {
  options: ConvertOptions
  stats: Ref<{ total: number; done: number; failed: number; cancelled: number; current: number }>
  running: Ref<boolean>
  adding: Ref<boolean>
  addingProgress: Ref<{ done: number; total: number }>
  remainingTotal: Ref<number>
  pendingSize: Ref<string | null>
}

/** Kalimat ringkas untuk UI: format yang akan dihasilkan dan isi status bar. */
export function useStatusText(sources: StatusSources) {
  const { options, stats, running, adding, addingProgress, remainingTotal, pendingSize } = sources

  const audioSummary = () => {
    const { summary } = t.value
    const info = AUDIO_FORMAT_INFO[options.format]
    if (options.format === 'wav') return summary.lossless(`${info.label} ${options.wavDepth}-bit`)
    return info.lossless ? summary.lossless(info.label) : `${info.label} ${options.bitrate} kbps`
  }

  /** Bagian ringkasan video di antara nama format dan volume. */
  const videoDetails = () => {
    const { videoFormat, videoQuality, videoResolution, videoDepth, doubleRate } = options
    const rate = doubleRate ? '50p/60p' : ''
    if (videoFormat === 'dxv') {
      const screen = screenSize(videoFormat, options.screenFit, options.screenWidth, options.screenHeight)
      return [screen ? `${screen.width}×${screen.height}` : '', rate]
    }
    const { qualities } = t.value.video
    return [
      isEditingFormat(videoFormat) ? EDITING_PROFILES[videoFormat][videoQuality] : qualities[videoQuality],
      videoFormat === 'h265' && videoDepth === '10' ? '10-bit' : '',
      videoResolution === 'source' ? '' : `${videoResolution}p`,
      rate,
    ]
  }

  const outputSummary = computed(() => {
    const { summary, video } = t.value
    const loudness = options.loudness === 'off' ? '' : loudnessLabel(options.loudness)
    if (options.kind === 'audio') return [audioSummary(), loudness].filter(Boolean).join(' · ')
    const { label } = video.formats[options.videoFormat]
    if (options.videoFormat === 'copy') return summary.copy(label)
    return [label, ...videoDetails(), loudness].filter(Boolean).join(' · ')
  })

  const statusLine = computed(() => {
    const s = stats.value
    const text = t.value.statusLine
    const eta = formatEta(remainingTotal.value)
    if (adding.value) {
      const { done, total } = addingProgress.value
      return total > 1 ? text.readingOf(done, total) : text.reading
    }
    if (s.total === 0) return text.empty
    if (running.value && s.current > 0) return text.processing(s.current, s.total, eta)
    const parts = [text.files(s.total)]
    if (s.done) parts.push(text.done(s.done))
    if (s.failed) parts.push(text.failed(s.failed))
    if (s.cancelled) parts.push(text.cancelled(s.cancelled))
    if (s.done < s.total) parts.push(text.estimate(pendingSize.value ?? '-', eta))
    return parts.join(' · ')
  })

  return { outputSummary, statusLine }
}
