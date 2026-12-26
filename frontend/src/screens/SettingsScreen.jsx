import { useState } from 'react'
import ArtStylePicker from '../components/ArtStylePicker'
import CameraDialog from '../components/CameraDialog'
import Segmented from '../components/Segmented'
import VoicePicker from '../components/VoicePicker'
import { commentaryOn, setCommentaryOn } from '../cinematic/commentary'
import { finishCallsOn, setFinishCallsOn } from '../hooks/useFinishCall'
import { post } from '../config/api'
import { load, store } from '../config/storage'
import { WALK_LENGTHS, setWalkLength, walkLength } from '../config/walkons'

const ON_OFF = [[true, 'On'], [false, 'Off']]

function Section({ title, children }) {
  return (
    <section className="rounded-lg bg-panel p-5 sm:p-6 flex flex-col gap-4">
      <h2 className="heading">{title}</h2>
      {children}
    </section>
  )
}

function Row({ label, hint, children }) {
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
      <div className="flex-[1_1_11.25rem]">
        <div className="font-semibold">{label}</div>
        {hint && <div className="text-mute text-[0.9375rem]">{hint}</div>}
      </div>
      <div className="flex-[2_1_15rem] min-w-0">{children}</div>
    </div>
  )
}

function Scoring({ config, onSave }) {
  const [source, setSource] = useState(null)   // null until changed here
  const [url, setUrl] = useState(null)
  const [state, setState] = useState(null)     // null | 'busy' | error text
  const [camera, setCamera] = useState(null)

  const src = source ?? (config.source === 'autodarts' ? 'autodarts' : 'native')
  const address = url ?? config.autodarts_url
  const dirty = (source != null && source !== config.source) || (url != null && url !== config.autodarts_url)

  const save = async () => {
    setState('busy')
    const error = await onSave({ source: src, autodarts_url: address })
    setState(error)
    if (!error) { setSource(null); setUrl(null) }
  }

  return (
    <Section title="Scoring">
      <Row label="Who watches the board">
        <Segmented label="Who watches the board" value={src} onChange={setSource}
          options={[['native', 'Our cameras'], ['autodarts', 'Autodarts']]} />
      </Row>
      {src === 'autodarts' && (
        <Row label="Board manager address" hint={config.source === 'autodarts'
          ? (config.autodarts_connected ? 'Connected' : 'Not connected') : undefined}>
          <input value={address} onChange={(e) => setUrl(e.target.value)} aria-label="Board manager address"
            placeholder="ws://localhost:3180/api/events" className="field w-full" />
        </Row>
      )}
      {dirty && <button type="button" disabled={state === 'busy'} onClick={save} className="btn-go text-[1.375rem]">{state === 'busy' ? 'Saving…' : 'Save'}</button>}
      {state && state !== 'busy' && <p role="alert" className="font-semibold">{state}</p>}
      {config.source === 'autodarts' ? (
        <p className="text-mute">Autodarts looks after the cameras. Line them up in its own board manager, usually at http://localhost:3180.</p>
      ) : (
        <Row label="Cameras" hint={config.cameras_present === false ? 'No cameras found' : 'Line up again whenever a camera moves'}>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn" onClick={() => setCamera('align')}>Line up the cameras</button>
            <button type="button" className="btn" onClick={() => setCamera('check')}>Check the picture</button>
          </div>
        </Row>
      )}
      {camera && <CameraDialog kind={camera} onClose={() => setCamera(null)} />}
    </Section>
  )
}

function StopServer() {
  const [state, setState] = useState('idle')   // idle | confirm | stopping | refused
  const stop = async () => {
    setState('stopping')
    // The server usually exits before it can reply, so no answer means it worked.
    const res = await post('/shutdown')
    if (res && !res.ok) setState('refused')
  }
  if (state === 'stopping') return <p role="status">Stopping. You can close this tab.</p>
  return (
    <div className="flex flex-wrap items-center gap-2">
      {state === 'confirm' ? (
        <>
          <button type="button" className="btn bg-treble border-treble text-white" onClick={stop}>Yes, stop it</button>
          <button type="button" className="btn" onClick={() => setState('idle')}>Cancel</button>
        </>
      ) : <button type="button" className="btn" onClick={() => setState('confirm')}>Stop the server</button>}
      {state === 'refused' && <p role="alert">The server can only be stopped from the computer it runs on.</p>}
    </div>
  )
}

export default function SettingsScreen({ config, onSaveConfig, hasLiveGame, broadcast, onBroadcast, onDemo }) {
  const [commentary, setCommentary] = useState(commentaryOn)
  const [walkOns, setWalkOns] = useState(walkLength)
  const [finish, setFinish] = useState(finishCallsOn)
  const [recording, setRecording] = useState(() => load('debugRecording', false))

  return (
    <div className="flex flex-col gap-5 max-lg:max-w-3xl">
      <h1 className="title">Settings</h1>
      <div className="grid lg:grid-cols-2 gap-5 items-start">

      <Section title="Match night">
        <Row label="Match screen" hint="You can switch during a match too">
          <Segmented label="Match screen" value={broadcast} onChange={onBroadcast}
            options={[[false, 'Scoreboard'], [true, 'Broadcast show']]} />
        </Row>
        <Row label="Walk-ons" hint="In the broadcast show. Three or more players always get short ones">
          <Segmented label="Walk-ons" value={walkOns} options={WALK_LENGTHS}
            onChange={(length) => { setWalkOns(length); setWalkLength(length) }} />
        </Row>
        <Row label="Drawing style" hint="How every character is drawn"><ArtStylePicker /></Row>
        <Row label="Caller voice"><VoicePicker /></Row>
        <Row label="Commentary" hint="A second voice that backs the players in the broadcast show">
          <Segmented label="Commentary" value={commentary} options={ON_OFF}
            onChange={(on) => { setCommentary(on); setCommentaryOn(on) }} />
        </Row>
        <Row label="Read out the finish" hint="“Triple nineteen, double ten”, for people, not the computer">
          <Segmented label="Read out the finish" value={finish} options={ON_OFF}
            onChange={(on) => { setFinish(on); setFinishCallsOn(on) }} />
        </Row>
        <Row label="Broadcast demo" hint="A made-up final, start to finish">
          <button type="button" className="btn" onClick={onDemo}>Watch the demo</button>
        </Row>
      </Section>

      <div className="flex flex-col gap-5">
      <Scoring config={config} onSave={onSaveConfig} />

      <Section title="Fixing problems">
        <Row label="Record matches for debugging" hint="Saves every camera frame, so it fills the disk quickly">
          <Segmented label="Record matches for debugging" value={recording} options={ON_OFF}
            onChange={(on) => { setRecording(on); store('debugRecording', on) }} />
        </Row>
        <Row label="Test the live match" hint={hasLiveGame ? undefined : 'Start a match first'}>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn" disabled={!hasLiveGame} onClick={() => post('/debug/simulate_hit')}>Score a T20</button>
            <button type="button" className="btn" disabled={!hasLiveGame} onClick={() => post('/debug/enter_review')}>Ask about a missed dart</button>
          </div>
        </Row>
        <Row label="Finished for the night"><StopServer /></Row>
      </Section>
      </div>
      </div>
    </div>
  )
}
