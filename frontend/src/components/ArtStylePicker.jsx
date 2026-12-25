import Segmented from './Segmented'
import { ART_STYLES, setArtStyle, useArtStyle } from '../config/artStyle'

// How characters are drawn, everywhere in the app at once.
export default function ArtStylePicker() {
  const style = useArtStyle()
  return <Segmented label="Drawing style" value={style} onChange={setArtStyle} options={ART_STYLES} />
}
