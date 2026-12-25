import { useEffect, useState } from 'react'
import {
  sound, unlockAudio, getAvailableVoices, setSelectedVoice, getSelectedVoiceURI, onVoicesReady,
  KOKORO_VOICES, kokoroStatus, setKokoroProgressCallback,
} from '../cinematic/audio'

const LANG = { 'en-GB': 'UK', 'en-US': 'US' }

// Neural (Kokoro) voices are identified by a "kokoro:" prefix on the URI;
// everything else is a browser speech voice.
export default function VoicePicker() {
  const [systemVoices, setSystemVoices] = useState([])
  const [selected, setSelected] = useState(() => getSelectedVoiceURI() || '')
  const [testing, setTesting] = useState(false)
  const [status, setStatus] = useState(() => kokoroStatus())
  const [progress, setProgress] = useState(0)

  useEffect(() => {
    onVoicesReady(() => {
      setSystemVoices(getAvailableVoices())
      setSelected(getSelectedVoiceURI() || '')
    })
  }, [])

  useEffect(() => {
    if (!status.loading) return
    const id = setInterval(() => setStatus({ ...kokoroStatus() }), 200)
    setKokoroProgressCallback(setProgress)
    return () => { clearInterval(id); setKokoroProgressCallback(null) }
  }, [status.loading])

  const choose = (uri) => {
    setSelected(uri)
    setSelectedVoice(uri)
    setStatus({ ...kokoroStatus() })
  }

  const test = () => {
    unlockAudio()
    setTesting(true)
    sound.say('<speak><prosody rate="fast" pitch="+3st">One hundred and eighty!</prosody></speak>', { priority: true })
    setTimeout(() => setTesting(false), 3500)
  }

  const uk = systemVoices.filter((v) => v.lang === 'en-GB')
  const others = systemVoices.filter((v) => v.lang !== 'en-GB')
  const option = (v) => (
    <option key={v.voiceURI} value={v.voiceURI}>{v.name} ({LANG[v.lang] ?? v.lang}){v.localService ? '' : ', needs internet'}</option>
  )

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <select value={selected} onChange={(e) => choose(e.target.value)} aria-label="Caller voice" className="field flex-[1_1_220px]">
          <option value="">Automatic</option>
          <optgroup label="Natural voices (recommended)">
            {KOKORO_VOICES.map((v) => <option key={v.id} value={`kokoro:${v.id}`}>{v.label} ({LANG[v.lang] ?? v.lang})</option>)}
          </optgroup>
          {uk.length > 0 && <optgroup label="Voices on this computer, UK">{uk.map(option)}</optgroup>}
          {others.length > 0 && <optgroup label="Voices on this computer, other">{others.map(option)}</optgroup>}
        </select>
        <button type="button" className="btn" disabled={testing} onClick={test}>{testing ? 'Speaking…' : 'Test voice'}</button>
      </div>
      {status.loading && (
        <label className="text-mute flex items-center gap-3">Downloading the voice
          <progress value={progress} max="100" className="flex-1 h-2 accent-[var(--color-sisal)]" /> {progress}%
        </label>
      )}
      {status.error && !status.loading && (
        <p role="status">
          That voice didn’t load, so a voice on this computer is used instead ({status.error}).{' '}
          <button type="button" className="underline font-semibold min-h-11"
            onClick={() => choose(selected.startsWith('kokoro:') ? selected : 'kokoro:bm_george')}>Try again</button>
        </p>
      )}
    </div>
  )
}
