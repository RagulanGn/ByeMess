#!/usr/bin/env node
/**
 * Génère demo/Téléchargement/ à partir de demo/scenario.json.
 *
 * scenario.json est la source de vérité : ce script ne fait que matérialiser
 * un fichier par entrée, donc le corpus et les décisions de tri ne peuvent pas
 * diverger. Rejouable à l'infini (le corpus est recréé de zéro).
 *
 * Les PDF et PNG produits sont réellement valides (xref, CRC32) pour que le
 * Finder affiche les bonnes vignettes et que Quick Look fonctionne en démo.
 */
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { deflateSync } from 'node:zlib';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CORPUS = join(ROOT, 'demo', 'Téléchargement');
const scenario = JSON.parse(readFileSync(join(ROOT, 'demo', 'scenario.json'), 'utf8'));

/* ---------- PDF valide, minimal ---------- */

function makePdf(title, lines) {
  const esc = (s) => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  let text = 'BT\n/F1 16 Tf\n56 780 Td\n22 TL\n';
  text += `(${esc(title)}) Tj T*\nT*\n`;
  text += '/F1 11 Tf\n';
  for (const l of lines) text += `(${esc(l)}) Tj T*\n`;
  text += 'ET\n';

  const objs = [
    '<</Type/Catalog/Pages 2 0 R>>',
    '<</Type/Pages/Kids[3 0 R]/Count 1>>',
    '<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>',
    `<</Length ${Buffer.byteLength(text, 'latin1')}>>\nstream\n${text}endstream`,
    '<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [];
  objs.forEach((o, i) => {
    offsets.push(Buffer.byteLength(pdf, 'latin1'));
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xrefStart = Buffer.byteLength(pdf, 'latin1');
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) pdf += `${String(off).padStart(10, '0')} 00000 n \n`;
  pdf += `trailer\n<</Size ${objs.length + 1}/Root 1 0 R>>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}

/* ---------- PNG valide ---------- */

const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

function makePng(width, height, hue) {
  const raw = Buffer.alloc(height * (1 + width * 3));
  for (let y = 0; y < height; y++) {
    const rowStart = y * (1 + width * 3);
    raw[rowStart] = 0; // filtre "none"
    for (let x = 0; x < width; x++) {
      // dégradé doux, pour que la vignette ressemble à une vraie capture
      const t = x / width;
      const v = y / height;
      const p = rowStart + 1 + x * 3;
      raw[p] = Math.round(235 - 70 * t + 12 * v * Math.sin(hue));
      raw[p + 1] = Math.round(236 - 40 * v + 18 * Math.cos(hue + t));
      raw[p + 2] = Math.round(238 - 20 * t - 30 * v * Math.sin(hue * 1.7));
    }
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const td = Buffer.concat([Buffer.from(type, 'latin1'), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(td), 0);
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // profondeur
  ihdr[9] = 2; // RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/* ---------- Contenus texte sur mesure ---------- */
/* Tout est FACTICE et volontairement reconnaissable comme tel. */

const TEXT_OVERRIDES = {
  'mots de passe.txt': [
    '# SYNTHETIC - demo file, no real credentials',
    '',
    'boite mail    demo@example.com / CHANGEME-exemple-1',
    'crm           demo@example.com / CHANGEME-exemple-2',
    'wifi bureau   CHANGEME-exemple-3',
  ].join('\n'),
  'credentials_prod.env': [
    '# SYNTHETIC - example values, unusable',
    'AWS_ACCESS_KEY_ID=EXEMPLE_FACTICE',
    'AWS_SECRET_ACCESS_KEY=EXEMPLE_FACTICE_NE_PAS_UTILISER',
    'DATABASE_URL=postgres://exemple:exemple@localhost:5432/exemple',
    'STRIPE_SECRET_KEY=sk_test_EXEMPLE_FACTICE',
  ].join('\n'),
  id_rsa_backup: [
    '-----BEGIN OPENSSH PRIVATE KEY-----',
    'U1lOVEhFVElDIC0gdGhpcyBpcyBub3QgYSByZWFsIHByaXZhdGUga2V5Lg==',
    'REVNT05TVFJBVElPTiBGSUxFIE9OTFku',
    '-----END OPENSSH PRIVATE KEY-----',
  ].join('\n'),
  'export-clients-emails.csv': (() => {
    const rows = ['nom,prenom,email,telephone,societe'];
    const noms = ['Martin', 'Bernard', 'Dubois', 'Robert', 'Petit', 'Durand', 'Leroy', 'Moreau'];
    const prenoms = ['Camille', 'Alex', 'Sacha', 'Charlie', 'Noa', 'Lou', 'Eden', 'Maël'];
    for (let i = 0; i < 24; i++) {
      const n = noms[i % noms.length];
      const p = prenoms[i % prenoms.length];
      rows.push(`${n},${p},${p.toLowerCase()}.${n.toLowerCase()}@example.com,+33600000${String(i).padStart(3, '0')},Company ${i + 1}`);
    }
    rows.push('# SYNTHETIC - 24 demo rows (the scenario claims 1284)');
    return rows.join('\n');
  })(),
  'Untitled.md': 'remember to follow up\nand also\n',
  'Sans titre 3.docx': '',
};

/* ---------- Génération ---------- */

const BINARY_FILLER = new Set(['.dmg', '.pkg', '.zip', '.heic', '.m4a', '.mp4', '.docx', '.pptx', '.xlsx']);

function bodyLines(entry) {
  const lines = [entry.summary];
  if (entry.tags?.length) lines.push('', `Keywords: ${entry.tags.join(', ')}`);
  lines.push('', '--', 'Synthetic file generated for the Clean Memory demo.');
  return lines;
}

async function main() {
  await rm(CORPUS, { recursive: true, force: true });
  await mkdir(CORPUS, { recursive: true });

  let hue = 0;
  for (const entry of scenario.files) {
    const ext = extname(entry.file).toLowerCase();
    const target = join(CORPUS, entry.file);
    let data;

    if (Object.prototype.hasOwnProperty.call(TEXT_OVERRIDES, entry.file)) {
      data = Buffer.from(TEXT_OVERRIDES[entry.file], 'utf8');
    } else if (ext === '.pdf') {
      data = makePdf(entry.file.replace(/\.pdf$/i, ''), bodyLines(entry));
    } else if (ext === '.png') {
      hue += 1.1;
      data = makePng(640, 400, hue);
    } else if (ext === '.md' || ext === '.txt' || ext === '.csv' || ext === '.env' || ext === '') {
      data = Buffer.from(`# ${entry.file}\n\n${bodyLines(entry).join('\n')}\n`, 'utf8');
    } else if (BINARY_FILLER.has(ext)) {
      // remplissage déterministe : l'icône Finder vient de l'extension
      const size = ext === '.mp4' || ext === '.dmg' ? 180_000 : 24_000;
      const buf = Buffer.alloc(size);
      for (let i = 0; i < size; i++) buf[i] = (i * 37 + entry.file.length * 11) & 0xff;
      buf.write(`SYNTHETIC ${entry.file} `, 0, 'latin1');
      data = buf;
    } else {
      data = Buffer.from(`SYNTHETIC ${entry.file}\n`, 'utf8');
    }

    await writeFile(target, data);
  }

  console.log(`✓ ${scenario.files.length} fichiers générés dans demo/Téléchargement/`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
