import { VIC_OUTLINE_PATH, VIC_OUTLINE_VIEWBOX } from './vicOutline'

interface Props {
  onFit: () => void
  onIn: () => void
  onOut: () => void
  /** The full-extent button's words; the main map says Victoria, a lens map may frame less. */
  fitLabel?: string
  testId?: string
}

/**
 * The map's zoom buttons (VE-74, ADR 0024), shared by the main map and the More ways maps (VE-327) so they sit in the same
 * place with the same look. Desktop shows the full-extent button above + and -; phones hide it (map.css) and the host
 * offers its own worded way back.
 */
export function ZoomButtons({ onFit, onIn, onOut, fitLabel = 'Show all of Victoria', testId = 'map-fit' }: Props) {
  return (
    <div className="map-zoom">
      {/* Desktop only (CSS), above + and -: back to the whole state. The icon is Victoria's real outline (ADR 0024). */}
      <button type="button" className="map-zoom__fit" data-testid={testId} aria-label={fitLabel} title={fitLabel} onClick={onFit}>
        <svg viewBox={VIC_OUTLINE_VIEWBOX} aria-hidden="true">
          <path d={VIC_OUTLINE_PATH} />
        </svg>
      </button>
      <button type="button" aria-label="Zoom in" onClick={onIn}>
        <svg viewBox="0 0 18 18" aria-hidden="true">
          <path d="M9 3v12M3 9h12" />
        </svg>
      </button>
      <button type="button" aria-label="Zoom out" onClick={onOut}>
        <svg viewBox="0 0 18 18" aria-hidden="true">
          <path d="M3 9h12" />
        </svg>
      </button>
    </div>
  )
}
