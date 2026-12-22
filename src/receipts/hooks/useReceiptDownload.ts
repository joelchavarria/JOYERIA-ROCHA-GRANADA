import { useCallback, useEffect, useRef, useState } from 'react';
import { receiptFilename } from '../document';
import type { ReceiptDocument } from '../types';

export function useReceiptDownload(receipt: ReceiptDocument) {
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState('');
  const busy = useRef(false);
  const active = useRef(true);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const download = useCallback(async () => {
    if (busy.current) return;
    busy.current = true; setDownloading(true); setDownloadError('');
    try {
      const [{ createReceiptPdf }, { receiptLogoPng }] = await Promise.all([import('../pdf/createReceiptPdf'), import('../pdf/logo')]);
      const logo = await receiptLogoPng(receipt.business.logoUrl);
      if (!active.current) return;
      const bytes = createReceiptPdf(receipt, logo);
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url; link.download = receiptFilename(receipt.sale.reference); link.rel = 'noopener';
      document.body.appendChild(link); link.click(); link.remove();
      // Mobile browsers may read the blob after the click has returned.
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      if (active.current) setDownloadError('No pudimos preparar el archivo. Comprueba tu conexión y vuelve a pulsar Descargar PDF.');
    } finally { busy.current = false; if (active.current) setDownloading(false); }
  }, [receipt]);
  return { download, downloading, downloadError };
}
