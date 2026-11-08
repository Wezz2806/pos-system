import JsBarcode from 'jsbarcode'
import { labelBarcodeFormat } from '../domain/barcode'
import { formatRupiah } from '../domain/money'

export interface LabelItem {
  name: string
  unitName: string
  price: number
  code: string
  copies: number
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
}

/** Render barcode menjadi markup SVG. */
export function barcodeSvg(code: string, height = 38): string {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  JsBarcode(svg, code, {
    format: labelBarcodeFormat(code),
    displayValue: true,
    height,
    width: 1.6,
    fontSize: 11,
    margin: 0,
    textMargin: 2,
  })
  return svg.outerHTML
}

const LABEL_CSS = `
  @page { size: auto; margin: 5mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; }
  .sheet { display: flex; flex-wrap: wrap; gap: 2mm; }
  .label { width: 48mm; height: 30mm; padding: 2mm; border: 0.2mm dashed #bbb; overflow: hidden;
           display: flex; flex-direction: column; justify-content: space-between; page-break-inside: avoid; }
  .name { font-size: 9pt; font-weight: 700; line-height: 1.15; max-height: 2.3em; overflow: hidden; }
  .row { display: flex; justify-content: space-between; align-items: baseline; font-size: 8pt; }
  .price { font-size: 11pt; font-weight: 800; }
  .bc { text-align: center; line-height: 0; }
  .bc svg { max-width: 100%; height: 11mm; }
`

export function buildLabelsHtml(items: LabelItem[]): string {
  const labels: string[] = []
  for (const it of items) {
    const svg = barcodeSvg(it.code)
    for (let i = 0; i < Math.max(1, it.copies); i++) {
      labels.push(`
        <div class="label">
          <div class="name">${escapeHtml(it.name)}</div>
          <div class="row"><span>${escapeHtml(it.unitName)}</span><span class="price">${formatRupiah(it.price)}</span></div>
          <div class="bc">${svg}</div>
        </div>`)
    }
  }
  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Label Barcode</title>
    <style>${LABEL_CSS}</style></head><body><div class="sheet">${labels.join('')}</div></body></html>`
}

/** Cetak lewat iframe tersembunyi (tanpa membuka tab baru). */
export function printHtml(html: string): void {
  const iframe = document.createElement('iframe')
  iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;'
  iframe.srcdoc = html
  iframe.onload = () => {
    const win = iframe.contentWindow
    if (!win) return
    win.focus()
    win.print()
    window.setTimeout(() => iframe.remove(), 2000)
  }
  document.body.appendChild(iframe)
}

export function printLabels(items: LabelItem[]): void {
  printHtml(buildLabelsHtml(items))
}
