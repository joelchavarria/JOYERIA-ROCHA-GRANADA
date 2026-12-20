import { useCallback, useEffect, useRef, useState } from 'react';
import { salesRepository } from '../api/supabaseSalesRepository';
import type { SalesRepository, SaleSummary } from '../domain/types';
import type { ReceiptDocument } from '../../../receipts/types';

export function useSales(online: boolean, version: number, repository: SalesRepository = salesRepository) {
  const [sales, setSales] = useState<SaleSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState<ReceiptDocument | null>(null);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const receiptRequest = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!online) {
      receiptRequest.current?.abort();
      setLoading(false); setOpeningId(null);
      return;
    }
    const controller = new AbortController();
    setLoading(true); setError('');
    void repository.list(controller.signal).then(result => {
      if (!controller.signal.aborted) setSales(result);
    }).catch(() => {
      if (!controller.signal.aborted) { setSales([]); setError('No se pudieron consultar las ventas. Comprueba tu conexión y permisos.'); }
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [online, version, refreshVersion, repository]);

  useEffect(() => () => receiptRequest.current?.abort(), []);

  const closeReceipt = useCallback(() => {
    receiptRequest.current?.abort();
    setOpeningId(null); setReceipt(null);
  }, []);

  const openReceipt = useCallback(async (id: string) => {
    if (!online) return;
    receiptRequest.current?.abort();
    const controller = new AbortController(); receiptRequest.current = controller;
    setOpeningId(id); setError(''); setReceipt(null);
    try {
      const result = await repository.receipt(id, controller.signal);
      if (!controller.signal.aborted) setReceipt(result);
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'No se pudo cargar el comprobante.');
    } finally { if (!controller.signal.aborted) setOpeningId(null); }
  }, [online, repository]);

  return { sales, loading, openingId, error, receipt, openReceipt, closeReceipt, refresh: () => setRefreshVersion(value => value + 1) };
}
