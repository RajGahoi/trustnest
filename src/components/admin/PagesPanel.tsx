import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../../services/api';

type PageRow = { slug: string; title: string; body: string; published: number; updatedBy: string; updatedAt: string };

export const PagesPanel: React.FC = () => {
  const [pages, setPages] = useState<PageRow[]>([]);
  const [slug, setSlug] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [published, setPublished] = useState(true);
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    try { setPages(await api.adminListPages()); } catch (e) { setMessage(e instanceof Error ? e.message : 'Could not load pages.'); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const edit = (p: PageRow) => { setSlug(p.slug); setTitle(p.title); setBody(p.body); setPublished(Boolean(p.published)); setMessage(''); };
  const save = async () => {
    try {
      await api.adminSavePage(slug.trim().toLowerCase(), title, body, published);
      setMessage(`Saved. Visible at #page/${slug.trim().toLowerCase()}${published ? '' : ' (draft: not public)'}`);
      await load();
    } catch (e) { setMessage(e instanceof Error ? e.message : 'Could not save the page.'); }
  };

  const field = 'w-full px-3 py-2 bg-cream-50 border border-navy-900/15 rounded-xl text-xs text-navy-900 focus:outline-none focus:ring-2 focus:ring-orange-500';
  return (
    <div className="grid lg:grid-cols-3 gap-6">
      <div className="space-y-2">
        <h3 className="text-sm font-extrabold text-navy-900">Pages</h3>
        {pages.length === 0 && <p className="text-xs text-navy-700">No pages yet. Create one on the right.</p>}
        {pages.map(p => (
          <button key={p.slug} type="button" onClick={() => edit(p)} className="w-full text-left p-3 bg-white border border-navy-900/10 rounded-xl cursor-pointer hover:border-orange-500">
            <div className="text-xs font-bold text-navy-900">{p.title} {!p.published && <span className="text-navy-600">(draft)</span>}</div>
            <div className="text-[11px] text-navy-600">#page/{p.slug} · {p.updatedBy}</div>
          </button>
        ))}
      </div>
      <div className="lg:col-span-2 space-y-3">
        <h3 className="text-sm font-extrabold text-navy-900">Edit or create a page</h3>
        <input aria-label="Page address" className={field} value={slug} onChange={e => setSlug(e.target.value)} placeholder="Page address, e.g. about-us" />
        <input aria-label="Page title" className={field} value={title} onChange={e => setTitle(e.target.value)} placeholder="Title" />
        <textarea aria-label="Page text" className={`${field} min-h-[220px]`} value={body} onChange={e => setBody(e.target.value)}
          placeholder={'Write plain text. Start a line with "## " for a heading. Leave a blank line between paragraphs.'} />
        <label className="flex items-center gap-2 text-xs font-semibold text-navy-700">
          <input type="checkbox" className="accent-orange-500" checked={published} onChange={e => setPublished(e.target.checked)} /> Published (public)
        </label>
        <button type="button" onClick={save} className="px-4 py-2 rounded-xl bg-navy-900 text-white text-xs font-bold cursor-pointer">Save page</button>
        {message && <p role="status" className="text-xs font-semibold text-navy-800">{message}</p>}
      </div>
    </div>
  );
};
