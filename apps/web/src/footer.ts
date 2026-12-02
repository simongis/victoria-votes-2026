// ADR 0017 (amending hard rule 2): the provisional notice and the VEC attribution live in the info sheet behind "i",
// which is always visible. The page itself carries no attribution line; the replay or trial marker stays on screen.
/** The VEC's own suggested wording, kept verbatim. */
export const VEC_ATTRIBUTION = 'Data sourced from the Victorian Electoral Commission'
export const PROVISIONAL_NOTICE = `Provisional. ${VEC_ATTRIBUTION}.`
/** VE-226 (finding 12): once every seat is declared, "Provisional" beside "has won" jars; the attribution stays verbatim. */
export const DECLARED_NOTICE = `Declared results. ${VEC_ATTRIBUTION}.`
/** The short form for any shared image or export, so the label travels with a screenshot of the viz. */
export const PROVISIONAL_SHORT = 'Provisional, source: VEC'
/** ADR 0044 (VE-359): the info sheet's answer to "why is this map not the news maps". 44 words under the heading; it folds in VE-337 (won only when the VEC declares it) and ADR 0043 (early count reads Close) within the About and Map key word budgets. */
export const NEWS_MAPS_HEADING = 'Why does this map differ from news maps?'
export const NEWS_MAPS_NOTE = "News sites call or forecast seats; a seat is won only when the VEC declares it. This map differs when under a quarter of a seat's votes have final-two figures (it reads Close) or the VEC's final two may not be the top two."
