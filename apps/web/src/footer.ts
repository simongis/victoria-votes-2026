// ADR 0017 (amending hard rule 2): the provisional notice and the VEC attribution live in the info sheet behind "i",
// which is always visible. The page itself carries no attribution line; the replay or trial marker stays on screen.
/** The VEC's own suggested wording, kept verbatim. */
export const VEC_ATTRIBUTION = 'Data sourced from the Victorian Electoral Commission'
export const PROVISIONAL_NOTICE = `Provisional. ${VEC_ATTRIBUTION}.`
/** VE-226 (finding 12): once every seat is declared, "Provisional" beside "has won" jars; the attribution stays verbatim. */
export const DECLARED_NOTICE = `Declared results. ${VEC_ATTRIBUTION}.`
/** VE-337: why "leading" is not "won". Shown in About and the map's info while any seat is undeclared. */
export const MEDIA_CALLS_NOTE = 'Media outlets call seats from projections. The VEC declares seats after the full count, usually from the second week. This app shows the VEC count; a seat shows as won only when the VEC declares it.'
/** ADR 0043 (VE-354): why a seat with a very early final-two count reads Close and not as the VEC's pair suggests. */
export const EARLY_COUNT_NOTE = "Early count: until a quarter of a seat's votes have final-two figures, the seat reads Close and is led by first preferences."
/** The short form for any shared image or export, so the label travels with a screenshot of the viz. */
export const PROVISIONAL_SHORT = 'Provisional, source: VEC'
