import React, { Suspense, lazy, useEffect, useState } from 'react';
import { api } from '../api.js';

// Documents print with the Document Builder's page renderer.
const DocumentPrint = lazy(() => import('../../document/print/DocumentPrint.jsx'));

/**
 * #/print/:jobId — rendered only in the hidden export window. Loads the job
 * (document + options) from the main process, renders its pages and reports
 * "ready" (fonts, images and page SVGs final); the main process then prints
 * this page with printToPDF. Older manuals are converted to documents when
 * they are opened, so only documents are printed.
 */
export default function PrintView({ jobId }) {
  const [job, setJob] = useState(null);
  useEffect(() => {
    document.title = 'InkDesk · PDF';
    api.printJob(jobId).then(
      (next) => {
        if (next.manual?.kind !== 'document')
          return api.printFailed(
            jobId,
            'Open this manual once so it is converted to a document, then export it.',
          );
        setJob(next);
      },
      (error) => api.printFailed(jobId, error.message),
    );
  }, [jobId]);
  if (!job) return null;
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
}
