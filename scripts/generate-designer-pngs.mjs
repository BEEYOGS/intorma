/**
 * Generator aset PNG transparan open-source (CC0) lokal untuk Studio Desainer in.torma.
 * Jalankan ulang: node scripts/generate-designer-pngs.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const outDir = path.join(process.cwd(), 'public', 'assets', 'designer-png');
fs.mkdirSync(outDir, { recursive: true });

const assets = [
  {
    file: 'badge-promo.png',
    title: 'Badge Promo Spesial',
    category: 'Label',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600">
      <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ff6a00"/><stop offset="100%" stop-color="#ee0979"/></linearGradient></defs>
      <circle cx="300" cy="300" r="250" fill="url(#g)"/>
      <circle cx="300" cy="300" r="226" fill="none" stroke="rgba(255,255,255,0.45)" stroke-width="6" stroke-dasharray="16 10"/>
      <text x="300" y="278" font-family="Arial,sans-serif" font-size="86" font-weight="900" text-anchor="middle" fill="#ffffff" letter-spacing="4">PROMO</text>
      <text x="300" y="356" font-family="Arial,sans-serif" font-size="44" font-weight="700" text-anchor="middle" fill="#fef3c7" letter-spacing="6">SPESIAL</text>
    </svg>`,
  },
  {
    file: 'badge-best-seller.png',
    title: 'Badge Best Seller',
    category: 'Label',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600">
      <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fbbf24"/><stop offset="100%" stop-color="#b45309"/></linearGradient></defs>
      <circle cx="300" cy="300" r="255" fill="#18181b" stroke="url(#g)" stroke-width="16"/>
      <circle cx="300" cy="300" r="228" fill="none" stroke="#fbbf24" stroke-width="3" opacity="0.6"/>
      <text x="300" y="226" font-family="Arial,sans-serif" font-size="60" text-anchor="middle" fill="#fbbf24">&#9733; &#9733; &#9733;</text>
      <text x="300" y="315" font-family="Arial,sans-serif" font-size="78" font-weight="900" text-anchor="middle" fill="#ffffff">BEST</text>
      <text x="300" y="392" font-family="Arial,sans-serif" font-size="64" font-weight="800" text-anchor="middle" fill="#fbbf24" letter-spacing="4">SELLER</text>
    </svg>`,
  },
  {
    file: 'ribbon-sale.png',
    title: 'Pita Diskon / Sale',
    category: 'Ribbon',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="260" viewBox="0 0 800 260">
      <polygon points="0,55 95,55 95,205 0,205 42,130" fill="#991b1b"/>
      <polygon points="800,55 705,55 705,205 800,205 758,130" fill="#991b1b"/>
      <rect x="85" y="35" width="630" height="150" rx="16" fill="#ef4444"/>
      <rect x="102" y="52" width="596" height="116" rx="10" fill="none" stroke="rgba(255,255,255,0.5)" stroke-width="3" stroke-dasharray="12 8"/>
      <text x="400" y="132" font-family="Arial,sans-serif" font-size="76" font-weight="900" text-anchor="middle" fill="#ffffff" letter-spacing="8">BIG SALE</text>
    </svg>`,
  },
  {
    file: 'badge-gratis-ongkir.png',
    title: 'Stiker Gratis Ongkir',
    category: 'Label',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="260" viewBox="0 0 720 260">
      <rect x="20" y="20" width="680" height="220" rx="38" fill="#059669"/>
      <rect x="36" y="36" width="648" height="188" rx="28" fill="none" stroke="#d1fae5" stroke-width="5"/>
      <text x="360" y="124" font-family="Arial,sans-serif" font-size="62" font-weight="900" text-anchor="middle" fill="#ffffff" letter-spacing="3">GRATIS ONGKIR</text>
      <text x="360" y="184" font-family="Arial,sans-serif" font-size="34" font-weight="700" text-anchor="middle" fill="#a7f3d0" letter-spacing="5">AREA SINGKAWANG</text>
    </svg>`,
  },
  {
    file: 'badge-new-arrival.png',
    title: 'Badge New Arrival',
    category: 'Label',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600">
      <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#38bdf8"/><stop offset="100%" stop-color="#4f46e5"/></linearGradient></defs>
      <rect x="75" y="75" width="450" height="450" rx="72" transform="rotate(8 300 300)" fill="url(#g)"/>
      <text x="300" y="285" font-family="Arial,sans-serif" font-size="94" font-weight="900" text-anchor="middle" fill="#ffffff" letter-spacing="4">NEW</text>
      <text x="300" y="360" font-family="Arial,sans-serif" font-size="48" font-weight="800" text-anchor="middle" fill="#e0f2fe" letter-spacing="6">ARRIVAL</text>
    </svg>`,
  },
  {
    file: 'stamp-original.png',
    title: 'Stempel 100% Original',
    category: 'Stamp',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600">
      <circle cx="300" cy="300" r="248" fill="none" stroke="#10b981" stroke-width="18"/>
      <circle cx="300" cy="300" r="214" fill="none" stroke="#10b981" stroke-width="6" stroke-dasharray="12 8"/>
      <text x="300" y="275" font-family="Arial,sans-serif" font-size="96" font-weight="900" text-anchor="middle" fill="#10b981">100%</text>
      <text x="300" y="352" font-family="Arial,sans-serif" font-size="56" font-weight="800" text-anchor="middle" fill="#10b981" letter-spacing="6">ORIGINAL</text>
    </svg>`,
  },
  {
    file: 'frame-gold-corner.png',
    title: 'Bingkai Sudut Emas',
    category: 'Frame',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 800 800">
      <rect x="28" y="28" width="744" height="744" fill="none" stroke="#d4af37" stroke-width="10"/>
      <rect x="50" y="50" width="700" height="700" fill="none" stroke="#f3e5ab" stroke-width="3"/>
      <path d="M28 140 L28 28 L140 28" fill="none" stroke="#f59e0b" stroke-width="16"/>
      <path d="M660 28 L772 28 L772 140" fill="none" stroke="#f59e0b" stroke-width="16"/>
      <path d="M28 660 L28 772 L140 772" fill="none" stroke="#f59e0b" stroke-width="16"/>
      <path d="M660 772 L772 772 L772 660" fill="none" stroke="#f59e0b" stroke-width="16"/>
    </svg>`,
  },
  {
    file: 'stamp-siap-cetak.png',
    title: 'Stamp Siap Cetak ACC',
    category: 'Stamp',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="320" viewBox="0 0 720 320">
      <g transform="rotate(-6 360 160)">
        <rect x="30" y="40" width="660" height="240" rx="26" fill="none" stroke="#f97316" stroke-width="18"/>
        <rect x="56" y="66" width="608" height="188" rx="16" fill="none" stroke="#f97316" stroke-width="5"/>
        <text x="360" y="168" font-family="Arial,sans-serif" font-size="76" font-weight="900" text-anchor="middle" fill="#f97316" letter-spacing="6">SIAP CETAK</text>
        <text x="360" y="222" font-family="Arial,sans-serif" font-size="30" font-weight="700" text-anchor="middle" fill="#fdba74" letter-spacing="8">ACC STUDIO IN.TORMA</text>
      </g>
    </svg>`,
  },
];

const manifest = [];
for (const a of assets) {
  const outPath = path.join(outDir, a.file);
  const info = await sharp(Buffer.from(a.svg)).png({ compressionLevel: 9 }).toFile(outPath);
  manifest.push({
    file: a.file,
    url: `/assets/designer-png/${a.file}`,
    title: a.title,
    category: a.category,
    width: info.width,
    height: info.height,
    bytes: info.size,
    license: 'CC0 (Open Source lokal in.torma)',
  });
}

fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
console.log(`Generated ${manifest.length} transparent PNG assets in public/assets/designer-png`);
