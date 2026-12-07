import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';

/** Renders an admin-edited page. Text only (no raw HTML): "## Heading" lines become headings, blank lines split paragraphs. */
export const CmsPage: React.FC<{ slug: string }> = ({ slug }) => {
  const [page, setPage] = useState<{ title: string; body: string; updatedAt: string } | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    setPage(null); setMissing(false);
    api.getPage(slug).then(setPage).catch(() => setMissing(true));
  }, [slug]);

  if (missing) {
    return (
      <div className="pt-28 pb-20 max-w-xl mx-auto px-4 text-center">
        <h1 className="text-2xl font-extrabold text-navy-900">Page not found</h1>
        <p className="mt-2 text-sm text-navy-700">This page doesn&apos;t exist or isn&apos;t published yet.</p>
        <a href="#home" className="inline-block mt-4 px-4 py-2 rounded-xl bg-navy-900 text-white text-xs font-bold">Go to home</a>
      </div>
    );
  }
  if (!page) return <div className="pt-28 pb-20 text-center text-xs text-navy-700">Loading…</div>;

  const blocks = page.body.split(/\n{2,}/).map(b => b.trim()).filter(Boolean);
  return (
    <article className="pt-28 pb-20 max-w-3xl mx-auto px-4 sm:px-6">
      <h1 className="text-3xl font-extrabold text-navy-900">{page.title}</h1>
      <p className="text-[11px] text-navy-600 mt-1">Updated {new Date(page.updatedAt).toLocaleDateString('en-IN')}</p>
      <div className="mt-6 space-y-4 text-sm leading-relaxed text-navy-800">
        {blocks.map((b, i) => b.startsWith('## ')
          ? <h2 key={i} className="text-xl font-extrabold text-navy-900 pt-2">{b.slice(3)}</h2>
          : <p key={i} className="whitespace-pre-line">{b}</p>)}
      </div>
    </article>
  );
};
