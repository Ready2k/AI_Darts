import Dialog from './Dialog'
import StreamViewer from './StreamViewer'
import DebugSnapshot from './DebugSnapshot'
import { post } from '../config/api'

const KINDS = {
  detect: {
    title: 'Live detection',
    hint: 'What the cameras see while you play. Keys: B sets the bull reference, R recaptures the empty board, U undoes a dart, N starts a new game.',
  },
  align: {
    title: 'Line up the cameras',
    hint: 'Auto-detect fits the board. Drag the handles round until the numbers line up, then confirm each camera.',
  },
  check: { title: 'Camera check', hint: 'Live picture and frame rate for every camera.' },
}

// A camera stream at full size. Opening it starts that worker on the server.
export default function CameraDialog({ kind, onClose }) {
  const { title, hint } = KINDS[kind]
  const send = (type) => post('/event/align', { type })
  return (
    <Dialog title={title} onClose={onClose} wide>
      <p className="text-mute max-w-prose">{hint}</p>
      <StreamViewer scriptName={kind} interactive={kind !== 'check'} className="aspect-video max-h-[65vh] w-full" />
      <div className="flex flex-wrap gap-2">
        {kind === 'align' && (
          <>
            <button type="button" className="btn" onClick={() => send('auto')}>Auto-detect</button>
            <button type="button" className="btn bg-sisal border-sisal text-ink" onClick={() => send('confirm')}>Confirm this camera</button>
            <button type="button" className="btn" onClick={() => send('reset')}>Reset</button>
          </>
        )}
        {kind !== 'check' && <DebugSnapshot />}
      </div>
    </Dialog>
  )
}
