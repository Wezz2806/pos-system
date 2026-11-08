import { formatRupiah } from '../domain/money'
import { printHtml } from './printLabels'
import type { Sale, SaleItem } from '../db/types'

export interface ReceiptStoreConfig {
  name: string
  address?: string
  phone?: string
  footerNote?: string
  paperWidth?: '58mm' | '80mm'
}

export const DEFAULT_STORE_CONFIG: ReceiptStoreConfig = {
  name: 'TOKO KELONTONG',
  address: 'Jl. Raya Desa No. 12',
  phone: '0812-3456-7890',
  footerNote: 'Barang yang sudah dibeli tidak dapat ditukar/dikembalikan.\nTerima kasih atas kunjungan Anda!',
  paperWidth: '58mm',
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
}

export function buildReceiptHtml(
  sale: Sale,
  items: SaleItem[],
  customerName?: string,
  config: ReceiptStoreConfig = DEFAULT_STORE_CONFIG,
): string {
  const is58 = (config.paperWidth ?? '58mm') === '58mm'
  const widthMm = is58 ? '48mm' : '72mm'

  const dateStr = new Date(sale.date).toLocaleString('id-ID', {
    dateStyle: 'short',
    timeStyle: 'short',
  })

  const itemRows = items
    .map((it) => {
      const unitText = it.conversion > 1 ? ` (${it.unitName})` : ''
      return `
      <tr>
        <td colspan="2" class="item-name">${escapeHtml(it.productName)}${unitText}</td>
      </tr>
      <tr class="item-calc">
        <td>${it.qty} x ${formatRupiah(it.price)}</td>
        <td class="text-right">${formatRupiah(it.subtotal)}</td>
      </tr>
    `
    })
    .join('')

  const debtRow =
    sale.debtAmount > 0
      ? `
      <tr>
        <td>SISA BON:</td>
        <td class="text-right bold">${formatRupiah(sale.debtAmount)}</td>
      </tr>
    `
      : ''

  const discountRow =
    sale.discount > 0
      ? `
      <tr>
        <td>Diskon:</td>
        <td class="text-right">-${formatRupiah(sale.discount)}</td>
      </tr>
    `
      : ''

  const receiptCss = `
    @page { size: auto; margin: 0; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 3mm 2mm;
      font-family: 'Courier New', Courier, monospace, monospace;
      font-size: ${is58 ? '9pt' : '10pt'};
      line-height: 1.25;
      color: #000;
      width: ${widthMm};
    }
    .text-center { text-align: center; }
    .text-right { text-align: right; }
    .bold { font-weight: bold; }
    .header { margin-bottom: 2mm; }
    .store-name { font-size: ${is58 ? '12pt' : '14pt'}; font-weight: bold; margin-bottom: 1mm; }
    .divider { border-bottom: 1px dashed #000; margin: 2mm 0; }
    .table { width: 100%; border-collapse: collapse; }
    .table td { padding: 0.5mm 0; vertical-align: top; }
    .item-name { font-weight: bold; padding-top: 1mm; }
    .item-calc { font-size: 0.9em; }
    .totals { margin-top: 2mm; width: 100%; }
    .totals td { padding: 0.5mm 0; }
    .total-main { font-size: 1.15em; font-weight: bold; }
    .footer { margin-top: 3mm; font-size: 0.85em; white-space: pre-line; }
  `

  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8">
  <title>Struk ${sale.invoiceNo}</title>
  <style>${receiptCss}</style>
</head>
<body>
  <div class="header text-center">
    <div class="store-name">${escapeHtml(config.name)}</div>
    ${config.address ? `<div>${escapeHtml(config.address)}</div>` : ''}
    ${config.phone ? `<div>Telp: ${escapeHtml(config.phone)}</div>` : ''}
  </div>

  <div class="divider"></div>

  <table class="table">
    <tr>
      <td>Nota: ${escapeHtml(sale.invoiceNo)}</td>
      <td class="text-right">${dateStr}</td>
    </tr>
    ${
      customerName
        ? `<tr>
      <td colspan="2">Pelanggan: ${escapeHtml(customerName)}</td>
    </tr>`
        : ''
    }
    <tr>
      <td colspan="2">Metode: ${sale.paymentMethod.toUpperCase()}</td>
    </tr>
  </table>

  <div class="divider"></div>

  <table class="table">
    ${itemRows}
  </table>

  <div class="divider"></div>

  <table class="totals">
    <tr>
      <td>Subtotal:</td>
      <td class="text-right">${formatRupiah(sale.subtotal)}</td>
    </tr>
    ${discountRow}
    <tr class="total-main">
      <td>TOTAL:</td>
      <td class="text-right">${formatRupiah(sale.total)}</td>
    </tr>
    <tr>
      <td>Bayar:</td>
      <td class="text-right">${formatRupiah(sale.paidAmount)}</td>
    </tr>
    ${
      sale.paymentMethod === 'cash' && sale.paidAmount > 0
        ? `
      <tr>
        <td>Diterima:</td>
        <td class="text-right">${formatRupiah(sale.cashReceived)}</td>
      </tr>
      <tr>
        <td>Kembalian:</td>
        <td class="text-right">${formatRupiah(sale.changeGiven)}</td>
      </tr>
    `
        : ''
    }
    ${debtRow}
  </table>

  <div class="divider"></div>

  <div class="footer text-center">
    ${escapeHtml(config.footerNote ?? '')}
  </div>
</body>
</html>`
}

export function printReceipt(
  sale: Sale,
  items: SaleItem[],
  customerName?: string,
  config?: ReceiptStoreConfig,
): void {
  const html = buildReceiptHtml(sale, items, customerName, config)
  printHtml(html)
}
