'use client';

import React, { useState } from 'react';
import { FileText, Lock, ShieldCheck, Upload } from 'lucide-react';
import {
  formatCOP,
  parseColombianPdfStatementText,
  type CoreAccount,
  type ParsedPdfStatementRow,
} from '@financeflow/core';

export interface PdfStatementImporterProps {
  accounts: CoreAccount[];
  fallbackYear: number;
  onImportRows: (accountId: string, rows: ParsedPdfStatementRow[]) => void;
}

/**
 * Importador de extractos PDF bancarios colombianos con soporte de contraseña (Roadmap #6):
 * - Usa `pdfjs-dist` 100% en el navegador: el PDF y la contraseña NUNCA salen del dispositivo.
 * - Si el PDF requiere clave (cédula / últimos dígitos), solicita la contraseña de forma amigable.
 */
export function PdfStatementImporter({
  accounts,
  fallbackYear,
  onImportRows,
}: PdfStatementImporterProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [password, setPassword] = useState('');
  const [needsPassword, setNeedsPassword] = useState(false);
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<ParsedPdfStatementRow[]>([]);

  const parsePdf = async (file: File, pwd?: string) => {
    setLoading(true);
    setError(null);
    try {
      const buffer = await file.arrayBuffer();
      const pdfjs = await import('pdfjs-dist');
      pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

      const loadingTask = pdfjs.getDocument({
        data: new Uint8Array(buffer),
        password: pwd || undefined,
      });

      const doc = await loadingTask.promise;
      let fullText = '';
      for (let p = 1; p <= doc.numPages; p++) {
        const page = await doc.getPage(p);
        const content = await page.getTextContent();
        const pageText = content.items
          .map((item) => ('str' in item ? item.str : ''))
          .join(' ');
        fullText += `${pageText}\n`;
      }

      const extracted = parseColombianPdfStatementText(fullText, fallbackYear);
      setNeedsPassword(false);
      setRows(extracted);
      if (extracted.length === 0) {
        setError(
          'Leímos el PDF pero no encontramos líneas con fecha y monto estándar. Puedes usar también el importador CSV.',
        );
      }
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      const msg = err instanceof Error ? err.message : '';
      if (name === 'PasswordException' || /password/i.test(msg)) {
        setNeedsPassword(true);
        setError(
          pwd
            ? 'Contraseña incorrecta. En bancos colombianos suele ser tu número de cédula o los últimos dígitos.'
            : 'Este extracto PDF está protegido con contraseña. Escríbela abajo para abrirlo en tu navegador.',
        );
      } else {
        setError('No pudimos leer este archivo PDF. Verifica que no esté dañado.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="rounded-[28px] bg-rose-card border border-rose-subtle p-5 sm:p-7 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-bold tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-2">
            <FileText className="h-5 w-5 text-rose-500" aria-hidden="true" />
            <span>Importar extracto en PDF (con o sin contraseña)</span>
          </h2>
          <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
            Compatible con extractos de Bancolombia, Davivienda, Nequi, Nu y BBVA. Se procesa en tu dispositivo.
          </p>
        </div>
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 text-[10px] font-bold">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          Tu PDF no sale de tu equipo
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
        <label className="sm:col-span-5 space-y-1">
          <span className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">Cuenta destino</span>
          <select
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
            className="ff-select w-full min-h-[44px] px-3 text-sm"
          >
            {accounts.map((acc) => (
              <option key={acc.id} value={acc.id}>
                {acc.name}
              </option>
            ))}
          </select>
        </label>

        <label className="sm:col-span-7 cursor-pointer">
          <span className="sr-only">Seleccionar extracto PDF</span>
          <div className="min-h-[44px] px-4 py-2.5 rounded-xl border border-dashed border-rose-400/50 bg-rose-500/5 hover:bg-rose-500/10 flex items-center justify-center gap-2 text-xs font-bold text-rose-700 dark:text-rose-300 transition-colors">
            <Upload className="h-4 w-4" aria-hidden="true" />
            <span>{selectedFile ? selectedFile.name : 'Elegir archivo PDF del banco'}</span>
          </div>
          <input
            type="file"
            accept="application/pdf,.pdf"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              setSelectedFile(file);
              setPassword('');
              setRows([]);
              void parsePdf(file);
            }}
          />
        </label>
      </div>

      {needsPassword && selectedFile && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void parsePdf(selectedFile, password);
          }}
          className="flex flex-wrap gap-2 p-4 rounded-2xl ff-tile-amber animate-apple-view"
        >
          <div className="flex-1 min-w-[200px] relative">
            <Lock className="h-4 w-4 text-amber-600 dark:text-amber-300 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Contraseña del PDF (ej. tu cédula)"
              aria-label="Contraseña del extracto PDF"
              className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl bg-white dark:bg-zinc-900 border border-hairline text-sm text-zinc-950 dark:text-zinc-50"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="spring-interactive min-h-[44px] px-4 rounded-xl bg-brand-red text-white shadow-brand-red text-xs font-bold"
          >
            {loading ? 'Abriendo…' : 'Desbloquear PDF'}
          </button>
        </form>
      )}

      {error && (
        <div role="alert" className="rounded-xl bg-rose-500/10 border border-rose-500/20 px-4 py-3 text-xs font-medium text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {rows.length > 0 && (
        <div className="space-y-3 animate-apple-view">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
              {rows.length} movimiento(s) detectado(s) en el PDF
            </p>
            <button
              type="button"
              onClick={() => {
                if (!accountId) return;
                onImportRows(accountId, rows);
                setRows([]);
                setSelectedFile(null);
                setPassword('');
              }}
              className="spring-interactive min-h-[42px] px-4 rounded-full bg-brand-red text-white shadow-brand-red text-xs font-bold"
            >
              Importar {rows.length} movimientos
            </button>
          </div>
          <ul className="max-h-56 overflow-y-auto divide-y divide-[var(--hairline)] rounded-2xl surface-sunken border border-hairline px-3">
            {rows.slice(0, 12).map((row, idx) => (
              <li key={`${row.bookedOn}-${idx}`} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <p className="font-semibold text-zinc-950 dark:text-zinc-50 truncate">{row.description}</p>
                  <p className="text-[11px] text-zinc-500">{row.bookedOn}</p>
                </div>
                <span className="font-mono font-bold text-zinc-950 dark:text-white shrink-0">
                  {formatCOP(row.amountMinor, { explicitSign: true })}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
