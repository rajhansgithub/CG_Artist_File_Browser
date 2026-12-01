// Background jobs the sidebar lists: file copies and moves (hooks/useFileTransfers.js) and a batch convert that is
// running (components/BatchConvertModal.jsx). Only real work is listed; the list is empty, and the section hidden,
// when nothing is running.
import { useSyncExternalStore } from 'react';

let convertJob = null;
const listeners = new Set();
const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

// job: { id, title, rows: [{ status }], ended } or null
export function publishConvertJob(job) {
  convertJob = job;
  listeners.forEach((fn) => fn());
}

export function useConvertJob() {
  return useSyncExternalStore(subscribe, () => convertJob);
}

const MAX_DOTS = 24;

// One character per dot for a job's rows: '1' done, 'r' working, '0' waiting, 'x' failed, '2' a group with mixed
// states. More than 24 rows are grouped into 24 dots.
export function jobDots(statuses) {
  const code = (s) => (s === 'done' ? '1' : s === 'failed' ? 'x' : s === 'converting' || s === 'working' ? 'r' : '0');
  const n = statuses.length;
  if (n <= MAX_DOTS) return statuses.map(code).join('');
  const per = n / MAX_DOTS;
  let out = '';
  for (let i = 0; i < MAX_DOTS; i++) {
    const from = Math.floor(i * per);
    const to = Math.max(from + 1, Math.floor((i + 1) * per));
    const group = statuses.slice(from, to).map(code);
    if (group.includes('x')) out += 'x';
    else if (group.every((c) => c === '1')) out += '1';
    else if (group.every((c) => c === '0')) out += '0';
    else if (group.includes('r')) out += 'r';
    else out += '2';
  }
  return out;
}

// { id, title, dots, percent, detail } for the sidebar, from the live transfers and the convert job
export function sidebarJobs(transferJobs, convert) {
  const out = [];
  for (const job of transferJobs || []) {
    if (job.kind !== 'transfer' || job.summary) continue;
    const finished = job.rows.filter((r) => ['done', 'failed', 'cancelled'].includes(r.status)).length;
    const percent = job.bytesTotal > 0 ? Math.min(100, Math.round((job.bytesDone / job.bytesTotal) * 100)) : job.rows.length ? Math.round((finished / job.rows.length) * 100) : 0;
    const what = job.rows.length === 1 ? job.rows[0].name : `${job.rows.length} items`;
    out.push({
      id: job.id,
      title: `${job.mode === 'move' ? 'Moving' : 'Copying'} ${what}`,
      dots: jobDots(job.rows.map((r) => r.status)),
      percent,
      detail: `${finished} of ${job.rows.length}`
    });
  }
  if (convert && !convert.ended) {
    const rows = convert.rows;
    const finished = rows.filter((r) => ['done', 'failed', 'cancelled'].includes(r.status)).length;
    out.push({
      id: convert.id,
      title: convert.title,
      dots: jobDots(rows.map((r) => r.status)),
      percent: rows.length ? Math.round((finished / rows.length) * 100) : 0,
      detail: `${finished} of ${rows.length}`
    });
  }
  return out;
}
