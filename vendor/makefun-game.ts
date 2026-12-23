// Dossier builder for a make.fun browser-game entry (makefun/dossier/v1).
// Node standard library only; runs as-is under `node main.ts` (Node 22+).
//
// buildDossier(dir, caps) reads dir/game/ and dir/screenshots/ and returns
// the dossier as canonical-JSON bytes: a "## Game" summary block, then the
// game's source files (index.html first, the rest by path) fenced under
// headings, capped at caps.text_max_bytes, plus the screenshots in name
// order (first is the cover) with media type, sha256 and base64 payload.

import { createHash } from 'node:crypto';
import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface DossierCaps {
  text_max_bytes: number;
  screenshots?: { max: number; max_bytes: number };
  game_max_files?: number;
  game_max_bytes?: number;
  game_path_max_bytes?: number;
}

export class DossierError extends Error {
  readonly limit: string | null;
  constructor(message: string, limit: string | null = null) {
    super(message);
    this.name = 'DossierError';
    this.limit = limit;
  }
}

const SOURCE_EXT = /\.(?:html|js|mjs|css|glsl|vert|frag|wgsl|json)$/i;
const GENERATED = /\.min\.(?:js|mjs|css)$/i;
const byCodeUnit = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
const byteLen = (s: string): number => Buffer.byteLength(s, 'utf8');

type Cls = 'source' | 'vendored' | 'asset';
interface GameFile { path: string; bytes: number; cls: Cls }

function classify(path: string): Cls {
  const segs = path.split('/');
  const base = segs[segs.length - 1] ?? '';
  if (segs.slice(0, -1).includes('vendor') || GENERATED.test(base)) return 'vendored';
  return SOURCE_EXT.test(base) ? 'source' : 'asset';
}

function walkGame(gameDir: string, caps: DossierCaps): { files: GameFile[]; count: number; totalBytes: number } {
  const maxFiles = caps.game_max_files ?? Infinity;
  const maxBytes = caps.game_max_bytes ?? Infinity;
  const maxPath = caps.game_path_max_bytes ?? 1000;
  let root;
  try { root = lstatSync(gameDir); } catch { throw new DossierError('game/: no such directory'); }
  if (!root.isDirectory()) throw new DossierError('game/: not a directory');
  const files: GameFile[] = [];
  const stack = [''];
  let count = 0, totalBytes = 0;
  while (stack.length > 0) {
    const rel = stack.pop()!;
    for (const e of readdirSync(rel === '' ? gameDir : join(gameDir, rel), { withFileTypes: true })) {
      const path = rel === '' ? e.name : `${rel}/${e.name}`;
      if (byteLen(path) > maxPath) throw new DossierError(`game/${path}: path too long`, 'game_path_max_bytes');
      const st = lstatSync(join(gameDir, path));
      count++;
      if (count > maxFiles) throw new DossierError('game/: too many entries', 'game_max_files');
      if (st.isDirectory()) stack.push(path);
      else if (st.isFile()) {
        totalBytes += st.size;
        if (totalBytes > maxBytes) throw new DossierError('game/: too many bytes', 'game_max_bytes');
        files.push({ path, bytes: st.size, cls: classify(path) });
      } else throw new DossierError(`game/${path}: symbolic link or special file`);
    }
  }
  files.sort((a, b) => byCodeUnit(a.path, b.path));
  return { files, count, totalBytes };
}

function canonicalJson(value: unknown): string {
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new TypeError('canonicalJson: non-finite number');
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  const o = value as Record<string, unknown>;
  return `{${Object.keys(o).sort(byCodeUnit).map((k) => `${JSON.stringify(k)}:${canonicalJson(o[k])}`).join(',')}}`;
}

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG_MAGIC = [0xff, 0xd8, 0xff];
const opensWith = (b: Uint8Array, m: number[]): boolean => b.length >= m.length && m.every((v, i) => b[i] === v);

function languageOf(path: string): string {
  const ext = /\.([A-Za-z0-9]+)$/.exec(path)?.[1]?.toLowerCase() ?? '';
  if (ext === 'mjs' || ext === 'js') return 'js';
  if (['glsl', 'vert', 'frag'].includes(ext)) return 'glsl';
  return ['html', 'css', 'json', 'wgsl'].includes(ext) ? ext : 'text';
}

export function buildDossier(dir: string, caps: DossierCaps): Uint8Array {
  const max = caps.text_max_bytes;
  if (!Number.isSafeInteger(max) || max <= 0) throw new DossierError('caps.text_max_bytes must be a positive integer', 'text_max_bytes');
  const maxImages = Math.min(caps.screenshots?.max ?? 8, 8);
  const maxImageBytes = Math.min(caps.screenshots?.max_bytes ?? 4 * 1024 * 1024, 4 * 1024 * 1024);

  const gameDir = join(dir, 'game');
  const tree = walkGame(gameDir, caps);
  const index = tree.files.find((f) => f.path === 'index.html');
  if (!index) throw new DossierError('buildDossier: game/index.html: no such file');
  if (index.bytes > 1024 * 1024) throw new DossierError('buildDossier: game/index.html over 1 MiB');

  // screenshots
  const shotsDir = join(dir, 'screenshots');
  let names: string[];
  try {
    names = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.')).map((e) => e.name).sort(byCodeUnit);
  } catch { throw new DossierError('buildDossier: no screenshots/ directory'); }
  if (names.length === 0) throw new DossierError('buildDossier: screenshots/ holds no image');
  if (names.length > maxImages) throw new DossierError(`buildDossier: screenshots/ holds ${names.length} files, over the ${maxImages} allowed`, 'screenshots.max');
  const images = names.map((name) => {
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) throw new DossierError(`buildDossier: screenshots/${name}: bad name`);
    const bytes = new Uint8Array(readFileSync(join(shotsDir, name)));
    if (bytes.length > maxImageBytes) throw new DossierError(`buildDossier: screenshots/${name} is ${bytes.length} bytes, over the ${maxImageBytes} allowed`, 'screenshots.max_bytes');
    const media_type = opensWith(bytes, PNG_MAGIC) ? 'image/png' : opensWith(bytes, JPEG_MAGIC) ? 'image/jpeg' : null;
    if (media_type === null) throw new DossierError(`buildDossier: screenshots/${name} is neither a PNG nor a JPEG`);
    return { name, media_type, sha256: createHash('sha256').update(bytes).digest('hex'), base64: Buffer.from(bytes).toString('base64') };
  });

  // "## Game" block
  const sum = (cls: Cls) => tree.files.filter((f) => f.cls === cls).reduce((n, f) => n + f.bytes, 0);
  const nOf = (cls: Cls) => tree.files.filter((f) => f.cls === cls).length;
  const lines = ['## Game', '', `Source files: ${nOf('source')} (${sum('source')} bytes)`,
                 `Vendored files: ${nOf('vendored')} (${sum('vendored')} bytes)`];
  const vendored = tree.files.filter((f) => f.cls === 'vendored');
  if (vendored.length > 0) {
    const listed = vendored.slice(0, 24).map((f) => `game/${f.path} (${f.bytes} bytes)`);
    lines.push(`  ${listed.join(', ')}${vendored.length > 24 ? `, and ${vendored.length - 24} more` : ''}`);
  }
  const byExt = new Map<string, { n: number; bytes: number }>();
  for (const f of tree.files.filter((f) => f.cls === 'asset')) {
    const base = f.path.split('/').pop() ?? '';
    const dot = base.lastIndexOf('.');
    const ext = dot > 0 ? base.slice(dot + 1).toLowerCase() : '(none)';
    const at = byExt.get(ext) ?? { n: 0, bytes: 0 };
    at.n++; at.bytes += f.bytes; byExt.set(ext, at);
  }
  const extText = [...byExt].sort((a, b) => byCodeUnit(a[0], b[0]))
    .map(([ext, at]) => `${ext} ${at.n} (${at.bytes} bytes)`).join(', ');
  lines.push(`Assets: ${extText === '' ? 'none' : extText}`);
  lines.push(`Totals: ${tree.count} files and directories (${tree.totalBytes} bytes)`);

  // sources: index.html first, then the rest by path
  const sources = tree.files.filter((f) => f.cls === 'source')
    .sort((a, b) => (a.path === 'index.html' ? -1 : b.path === 'index.html' ? 1 : byCodeUnit(a.path, b.path)));
  const sections = sources.map((f) => {
    const raw = new Uint8Array(readFileSync(join(gameDir, f.path)));
    const text = new TextDecoder('utf-8').decode(raw);
    let nl = 0; for (const b of raw) if (b === 0x0a) nl++;
    const lineCount = raw.length === 0 ? 0 : raw[raw.length - 1] === 0x0a ? nl : nl + 1;
    let longest = 0; for (const run of text.match(/`+/g) ?? []) longest = Math.max(longest, run.length);
    const fence = '`'.repeat(Math.max(3, longest + 1));
    const heading = `### game/${f.path} (${lineCount} ${lineCount === 1 ? 'line' : 'lines'}, ${raw.length} bytes)\n\n`;
    const block = lineCount === 0 ? '' : `${fence}${languageOf(f.path)}\n${text}${text.endsWith('\n') ? '' : '\n'}${fence}\n\n`;
    return { heading, block, bytes: raw.length, text, fence, lineCount, path: f.path,
             size: byteLen(heading) + byteLen(block) };
  });

  const head = [...lines, '', '## Sources', '', ''].join('\n');
  const cutLine = (files: number, bytes: number) =>
    `[Cut at ${max} bytes: ${files} file${files === 1 ? '' : 's'} and ${bytes} bytes of source left out.]\n`;
  let out = head, used = byteLen(head), kept = 0;
  for (; kept < sections.length; kept++) {
    const rest = sections.slice(kept + 1);
    const tail = rest.length === 0 ? 0 : byteLen(cutLine(rest.length, rest.reduce((n, s) => n + s.bytes, 0)));
    if (used + sections[kept]!.size + tail > max) break;
    out += sections[kept]!.heading + sections[kept]!.block;
    used += sections[kept]!.size;
  }
  if (kept < sections.length) {
    const first = sections[kept]!;
    const rest = sections.slice(kept + 1);
    const after = rest.reduce((n, s) => n + s.bytes, 0);
    // fit as many whole lines of the first cut file as the room allows
    const room = max - used;
    const open = `${first.fence}${languageOf(first.path)}\n`;
    const close = `${first.fence}\n\n`;
    const note = (k: number) => `[${first.lineCount - k} of this file's ${first.lineCount} lines not shown.]\n`;
    const srcLines = first.text.split('\n');
    let best = 0, shown = 0;
    for (let k = 1; k < first.lineCount; k++) {
      shown += byteLen(srcLines[k - 1]!) + 1;
      const hiddenBytes = first.bytes - srcLines.slice(0, k).reduce((n, l) => n + byteLen(l) + 1, 0);
      if (byteLen(first.heading) + byteLen(open) + shown + byteLen(close) + byteLen(note(k))
          + byteLen(cutLine(rest.length, after + Math.max(0, hiddenBytes))) <= room) best = k;
    }
    if (best > 0) {
      const shownText = srcLines.slice(0, best).map((l) => `${l}\n`).join('');
      const hiddenBytes = Math.max(0, first.bytes - byteLen(shownText));
      out += `${first.heading}${open}${shownText}${close}${note(best)}${cutLine(rest.length, after + hiddenBytes)}`;
    } else {
      out += cutLine(rest.length + 1, after + first.bytes);
    }
  }
  if (byteLen(out) > max) throw new DossierError(`buildDossier: caps.text_max_bytes ${max} cannot hold even the Game block and the cut line`, 'text_max_bytes');

  const doc = { schema: 'makefun/dossier/v1', cover: 0, text: out.replace(/\n+$/, '\n'), images };
  const bytes = Buffer.from(canonicalJson(doc), 'utf8');
  if (bytes.length > 4 * 1024 * 1024) throw new DossierError('buildDossier: dossier over 4 MiB');
  return new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.length);
}
