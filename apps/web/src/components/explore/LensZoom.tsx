import { ZoomButtons } from '../map/ZoomButtons'
import '../map/map.css'
import type { StageZoom } from './useStageZoom'

/**
 * VE-327: a More ways map's zoom controls, the main map's own: + and - with the outline button above them on a desktop, and
 * on a phone (where the buttons give way to pinch, as on the main map) a worded "Whole state" button while zoomed in.
 *
 * VE-345: a touch-only view (the Hex views) has no + and -, as a desktop never zooms it; once a finger has zoomed it, the
 * "Whole state" button shows at any width (a touch laptop), and it is not drawn at all at rest.
 */
export function LensZoom({ zoom, touchOnly = false }: { zoom: StageZoom; touchOnly?: boolean }) {
  const zoomed = zoom.k > 1.01
  if (touchOnly && !zoomed) return null
  return (
    // data-k: how far in, free of the outline tier's units (for the e2e specs).
    <div className={touchOnly ? 'lens-zoomctl lens-zoomctl--touch' : 'lens-zoomctl'} data-zoomed={zoomed} data-k={zoom.k.toFixed(2)} data-testid="lens-zoom">
      <button type="button" className="map-whole" data-testid="lens-whole" title="Show all of Victoria" onClick={zoom.reset}>
        Whole state
      </button>
      {!touchOnly && <ZoomButtons onFit={zoom.reset} onIn={zoom.zoomIn} onOut={zoom.zoomOut} testId="lens-fit" />}
    </div>
  )
}
