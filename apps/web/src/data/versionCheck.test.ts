import { describe, expect, it } from 'vitest'
import { entryNameFromHtml, isNewVersion, runningEntryName } from './versionCheck'

const html = (src: string) => `<!doctype html><html><head><script type="module" crossorigin src="${src}"></script><link rel="stylesheet" href="/v/assets/index-r2l-abc.css"></head><body><div id="root"></div></body></html>`

describe('entryNameFromHtml', () => {
  it('reads the module script name, ignoring the path and the base', () => {
    expect(entryNameFromHtml(html('/victoria-votes-2026/assets/index-r2l-AbC_123.js'))).toBe('index-r2l-AbC_123.js')
  })
  it('reads it when attributes come in another order', () => {
    expect(entryNameFromHtml('<script src="./assets/index-r2m-x.js" type="module"></script>')).toBe('index-r2m-x.js')
  })
  it('is null when there is no module script (an error page, a captive portal)', () => {
    expect(entryNameFromHtml('<html><body>Sign in to the wifi</body></html>')).toBeNull()
  })
})

describe('isNewVersion', () => {
  it('same name: no prompt', () => expect(isNewVersion('index-r2l-a.js', 'index-r2l-a.js')).toBe(false))
  it('different name: prompt', () => expect(isNewVersion('index-r2l-a.js', 'index-r2m-b.js')).toBe(true))
  it('unknown on either side: no prompt', () => {
    expect(isNewVersion(null, 'index-r2m-b.js')).toBe(false)
    expect(isNewVersion('index-r2l-a.js', null)).toBe(false)
  })
})

describe('runningEntryName', () => {
  it('reads the entry script of the page that is running', () => {
    const doc = { querySelector: () => ({ getAttribute: () => '/x/assets/index-r2l-a.js' }) } as unknown as Document
    expect(runningEntryName(doc)).toBe('index-r2l-a.js')
  })
})
