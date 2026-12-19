'use client';

import { useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import type { ReactNode } from 'react';

interface PdfExportButtonProps {
  children: ReactNode;
}

function subscribeToPrintRoot(): () => void {
  return () => {};
}

function getPrintRootSnapshot(): HTMLElement | null {
  return document.getElementById('print-root');
}

function getServerPrintRootSnapshot(): null {
  return null;
}

export function PdfExportButton({ children }: PdfExportButtonProps) {
  const printRoot = useSyncExternalStore(
    subscribeToPrintRoot,
    getPrintRootSnapshot,
    getServerPrintRootSnapshot,
  );

  return (
    <>
      <button
        type="button"
        className="pdf-export-button"
        onClick={() => window.print()}
      >
        <span aria-hidden="true">↓</span>
        PDF
      </button>
      {printRoot &&
        createPortal(
          <article className="print-document">{children}</article>,
          printRoot,
        )}
    </>
  );
}
