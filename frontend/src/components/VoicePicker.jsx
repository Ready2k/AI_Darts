import { useEffect, useState } from 'react'
import {
  sound, unlockAudio, getAvailableVoices, setSelectedVoice, getSelectedVoiceURI, onVoicesReady,
  kokoroStatus, setKokoroProgressCallback, DEFAULT_VOICE,
} from '../cinematic/audio'
import { KOKORO_VOICES } from '../cinematic/voices'

const LANG = { 'en-GB': 'UK', 'en-US': 'US' }

// Neural (Kokoro) voices, listed in voices.js, are identified by a "kokoro:" prefix on the URI;
// everything else is a browser speech voice.
export default function VoicePicker() {
  const [systemVoices, setSystemVoices] = useState([])
  const [selected, setSelected] = useState(() => getSelectedVoiceURI() ?? DEFAULT_VOICE)
  const [testing, setTesting] = useState(false)
  const [status, setStatus] = useState(() => kokoroStatus())
  const [progress, setProgress] = useState(0)

  useEffect(() => {
    onVoicesReady(() => {
      setSystemVoices(getAvailableVoices())
      setSelected(getSelectedVoiceURI() ?? DEFAULT_VOICE)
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
    sound.stop()
    sound.say('One hundred and eighty!', { delivery: 'roar', priority: true })
    sound.say('Beautiful throwing! Keep that going.', { who: 'mate', delivery: 'excited', priority: true })
    sound.say('<speak>You require ninety-seven. <break time="150ms"/> Triple nineteen, double twenty.</speak>', { delivery: 'tense', priority: true })
    setTimeout(() => setTesting(false), 9000)
  }

  const uk = systemVoices.filter((v) => v.lang === 'en-GB')
  const others = systemVoices.filter((v) => v.lang !== 'en-GB')
  const caller = (v) => <option key={v.id} value={`kokoro:${v.id}`}>{v.label} ({LANG[v.lang] ?? v.lang})</option>
  const option = (v) => (
    <option key={v.voiceURI} value={v.voiceURI}>{v.name} ({LANG[v.lang] ?? v.lang}){v.localService ? '' : ', needs internet'}</option>
  )

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <select value={selected} onChange={(e) => choose(e.target.value)} aria-label="Caller voice" className="field flex-[1_1_13.75rem]">
          <option value="">Best voice on this computer</option>
          <optgroup label="Match callers (recommended)">{KOKORO_VOICES.filter((v) => v.pack).map(caller)}</optgroup>
          <optgroup label="More callers, slower to answer">{KOKORO_VOICES.filter((v) => !v.pack).map(caller)}</optgroup>
          {uk.length > 0 && <optgroup label="Voices on this computer, UK">{uk.map(option)}</optgroup>}
          {others.length > 0 && <optgroup label="Voices on this computer, other">{others.map(option)}</optgroup>}
        </select>
        <button type="button" className="btn" disabled={testing} onClick={test}>{testing ? 'Speaking…' : 'Test voice'}</button>
      </div>
      {status.loading && (
        <label className="text-mute flex items-center gap-3">Getting the voices ready, once only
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
