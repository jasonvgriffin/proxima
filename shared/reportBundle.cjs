const fs = require('fs');
const path = require('path');

const ISSUE = 'https://github.com/jasonvgriffin/proxima/issues/new';

function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i];
    for (let bit = 0; bit < 8; bit += 1) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function u16(n) {
  const buf = Buffer.alloc(2);
  buf.writeUInt16LE(n & 0xffff, 0);
  return buf;
}

function u32(n) {
  const buf = Buffer.alloc(4);
  buf.writeUInt32LE(n >>> 0, 0);
  return buf;
}

/** Stored (uncompressed) zip. Enough for logs and crash dumps. */
function zipStore(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.name.replace(/\\/g, '/'), 'utf8');
    const data = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data);
    const crc = crc32(data);
    const local = Buffer.concat([
      u32(0x04034b50),
      u16(20),
      u16(0),
      u16(0),
      u16(0),
      u16(0),
      u32(crc),
      u32(data.length),
      u32(data.length),
      u16(name.length),
      u16(0),
      name,
      data,
    ]);
    locals.push(local);
    centrals.push(
      Buffer.concat([
        u32(0x02014b50),
        u16(20),
        u16(20),
        u16(0),
        u16(0),
        u16(0),
        u16(0),
        u32(crc),
        u32(data.length),
        u32(data.length),
        u16(name.length),
        u16(0),
        u16(0),
        u16(0),
        u16(0),
        u32(0),
        u32(offset),
        name,
      ]),
    );
    offset += local.length;
  }
  const central = Buffer.concat(centrals);
  const end = Buffer.concat([
    u32(0x06054b50),
    u16(0),
    u16(0),
    u16(entries.length),
    u16(entries.length),
    u32(central.length),
    u32(offset),
    u16(0),
  ]);
  return Buffer.concat([...locals, central, end]);
}

function readDirFiles(dir, prefix, limit) {
  const out = [];
  if (!dir || !fs.existsSync(dir)) return out;
  const names = fs.readdirSync(dir).slice(0, limit);
  for (const name of names) {
    const full = path.join(dir, name);
    let stat;
    try {
      stat = fs.statSync(full);
    } catch {
      continue;
    }
    if (!stat.isFile()) continue;
    if (stat.size > 8 * 1024 * 1024) continue;
    out.push({ name: `${prefix}${name}`, data: fs.readFileSync(full) });
  }
  return out;
}

function clip(text, max) {
  const value = String(text ?? '').replace(/\s+/g, ' ').trim();
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

function githubIssueUrl(version, summary) {
  const title = `Proxima ${version} report`;
  const body = [
    `Proxima ${version}`,
    '',
    'Attach the report zip from this computer. Proxima does not upload it.',
    '',
    clip(summary, 700),
  ].join('\n');
  return `${ISSUE}?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
}

function mailtoUrl(version, summary) {
  const subject = `Proxima ${version} report`;
  const body = `Attach the report zip from this computer. Proxima does not upload it.\n\n${clip(summary, 700)}`;
  return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

function isAllowedReportUrl(url) {
  if (typeof url !== 'string' || url.length > 4000) return false;
  if (url.startsWith('mailto:?')) return !/[\r\n]/.test(url);
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && parsed.hostname === 'github.com' && parsed.pathname === '/jasonvgriffin/proxima/issues/new';
  } catch {
    return false;
  }
}

function buildReport({ version, summary, logDir, crashDir, outFile }) {
  const entries = [
    { name: 'summary.txt', data: Buffer.from(`Proxima ${version}\n${summary}\n`, 'utf8') },
    ...readDirFiles(logDir, 'logs/', 12),
    ...readDirFiles(crashDir, 'crashes/', 8),
  ];
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, zipStore(entries));
  return {
    zipPath: outFile,
    githubUrl: githubIssueUrl(version, summary),
    mailto: mailtoUrl(version, summary),
  };
}

module.exports = { buildReport, githubIssueUrl, isAllowedReportUrl, mailtoUrl, zipStore };
