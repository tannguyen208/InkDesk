import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api.js';
import { normalizeManual } from '../model/schema.js';
import { DocumentPages, usePagination } from '../templates/document.jsx';

// Document Builder documents print with their own page renderer.
const DocumentPrint = lazy(() => import('../../document/print/DocumentPrint.jsx'));

/**
 * #/print/:jobId — rendered only in the hidden export window. Loads the job
 * (document + options) from the main process, lays it out with the same
 * pagination and templates as Preview, and reports "ready" once the layout
 * was measured with final fonts and every image is decoded. The main process
 * then prints this page with printToPDF.
 */
export default function PrintView({ jobId }) {
  const [job, setJob] = useState(null);
  useEffect(() => {
    document.title = 'InkDesk · PDF';
    api
      .printJob(jobId)
      .then(async (job) => {
        if (job.manual?.kind === 'document') return { ...job, builder: true };
        const { migrateManual } = await import('../drawing/scene.js');
        return { ...job, manual: migrateManual(normalizeManual(job.manual)).manual };
      })
      .then(
        ({ manual, options, builder }) => {
          if (builder) return setJob({ manual, options, builder });
          const doc = manual;
          // The export dialog can print the fixed page wording in another language.
          setJob({
            manual: options.language ? { ...doc, language: options.language } : doc,
            options,
          });
        },
        (error) => api.printFailed(jobId, error.message),
      );
  }, [jobId]);
  if (job?.builder)
    return (
      <Suspense fallback={null}>
        <DocumentPrint
          record={job.manual}
          options={job.options}
          onReady={(info) => api.printReady(jobId, info)}
          onFailed={(message) => api.printFailed(jobId, message)}
        />
      </Suspense>
    );
  return job ? <PrintDocument jobId={jobId} manual={job.manual} options={job.options} /> : null;
}

function PrintDocument({ jobId, manual, options }) {
  const host = useRef(null);
  const sent = useRef(false);
  const assetUrl = useCallback(
    (assetId) => api.assetUrl(manual.id, manual.assets[assetId]),
    [manual],
  );
  const { plan, measurer, measuredFor, final } = usePagination(manual, assetUrl, { delay: 0 });
  // Excluded fixed pages keep the numbering (the TOC still refers to them).
  const printed = useMemo(
    () => ({
      ...plan,
      pages: plan.pages.filter(
        (page) =>
          (page.kind !== 'cover' || options.cover) &&
          (page.kind !== 'toc' || options.contents) &&
          (page.kind !== 'support' || options.support),
      ),
    }),
    [plan, options],
  );

  useEffect(() => {
    if (sent.current || !final || !plan.complete || measuredFor !== manual) return;
    sent.current = true;
    (async () => {
      await document.fonts?.ready;
      const images = [...host.current.querySelectorAll('.mc-print__pages img')];
      await Promise.all(images.map((image) => image.decode().catch(() => {})));
      // Screenshot drawings are rendered to SVG asynchronously.
      const started = Date.now();
      while (host.current.querySelector('.mc-print__pages [data-scene-pending]')) {
        if (Date.now() - started > 30000) throw new Error('Screenshot drawings did not render');
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      // Two frames: the decoded images and final layout are painted.
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      await api.printReady(jobId, { pages: printed.pages.length });
    })().catch((error) => api.printFailed(jobId, error.message));
  }, [final, plan, measuredFor, manual, printed, jobId]);

  return (
    <div className="mc-print" ref={host}>
      <div className="mc-print__pages">
        <DocumentPages manual={manual} plan={printed} assetUrl={assetUrl} />
      </div>
      {measurer}
    </div>
  );
}
