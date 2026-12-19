'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ReactNode } from 'react';

interface PdfExportButtonProps {
  children: ReactNode;
}

export function PdfExportButton({ children }: PdfExportButtonProps) {
  const [printRoot, setPrintRoot] = useState<HTMLElement | null>(null);

  useEffect(() => {
    setPrintRoot(document.getElementById('print-root'));
  }, []);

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
