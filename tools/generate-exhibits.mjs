import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(SCRIPT_DIR, '..', 'public', 'exhibits');
const MAX_BYTES = 8 * 1024;

const P = {
  ink: '#2a1512',
  parchment: '#f4e7cf',
  brass: '#d4a64a',
  oxblood: '#7a241d',
  teal: '#2f6f6a',
  cream: '#fff8ea',
  green: '#6f9a52',
};

const EXHIBITS = [
  {
    id: 'briefcase',
    label: 'Briefcase',
    alt: 'A brown leather briefcase with a brass clasp.',
    icon: `    <rect x="54" y="92" width="148" height="92" rx="16" fill="${P.oxblood}"/>
    <path d="M102 92V78c0-11 9-20 20-20h12c11 0 20 9 20 20v14" fill="none"/>
    <path d="M54 128h148" fill="none" stroke-width="6"/>
    <rect x="116" y="116" width="24" height="24" rx="5" fill="${P.brass}"/>`,
  },
  {
    id: 'clown-nose',
    label: 'Clown Nose',
    alt: 'A bright red round clown nose.',
    icon: `    <circle cx="128" cy="134" r="54" fill="${P.oxblood}"/>
    <ellipse cx="106" cy="114" rx="15" ry="10" fill="${P.cream}" stroke="none" transform="rotate(-28 106 114)"/>
    <path d="M206 74v20M196 84h20" stroke-width="7" fill="none"/>`,
  },
  {
    id: 'rubber-chicken',
    label: 'Rubber Chicken',
    alt: 'A rubber chicken with an orange beak and a red comb.',
    icon: `    <path d="M66 178c-8-18 0-36 16-42 6-18 22-30 40-30 4-16 18-28 36-28 22 0 38 16 38 34 0 14-8 26-20 32 14 6 22 20 22 34 0 18-16 30-36 30H94c-16 0-26-14-28-30z" fill="${P.brass}"/>
    <path d="M196 114l30 10-30 12z" fill="${P.oxblood}"/>
    <circle cx="172" cy="96" r="6" fill="${P.ink}" stroke="none"/>
    <path d="M158 76c4-8 12-10 18-8M170 70c4-8 12-10 18-6" fill="none" stroke="${P.oxblood}" stroke-width="6"/>
    <path d="M100 158c18 14 40 12 54-2" fill="none" stroke="${P.teal}" stroke-width="6"/>`,
  },
  {
    id: 'tiny-robot',
    label: 'Tiny Robot',
    alt: 'A boxy teal robot head with an antenna and bright eyes.',
    icon: `    <line x1="128" y1="70" x2="128" y2="46"/>
    <circle cx="128" cy="38" r="12" fill="${P.brass}"/>
    <rect x="54" y="74" width="24" height="44" rx="8" fill="${P.oxblood}"/>
    <rect x="178" y="74" width="24" height="44" rx="8" fill="${P.oxblood}"/>
    <rect x="66" y="66" width="124" height="124" rx="24" fill="${P.teal}"/>
    <rect x="88" y="94" width="80" height="58" rx="14" fill="${P.parchment}"/>
    <circle cx="110" cy="118" r="10" fill="${P.ink}" stroke="none"/>
    <circle cx="146" cy="118" r="10" fill="${P.ink}" stroke="none"/>
    <path d="M104 140h48" fill="none"/>`,
  },
  {
    id: 'trophy',
    label: 'Trophy',
    alt: 'A brass trophy cup with handles and a dark base.',
    icon: `    <path d="M76 62h104v40c0 30-22 56-52 56S76 132 76 102V62z" fill="${P.brass}"/>
    <path d="M76 78H56c-12 0-20 10-20 22s8 22 20 22h14" fill="none"/>
    <path d="M180 78h20c12 0 20 10 20 22s-8 22-20 22h-14" fill="none"/>
    <path d="M118 158h20v28h-20z" fill="${P.oxblood}"/>
    <rect x="88" y="184" width="80" height="20" rx="6" fill="${P.oxblood}"/>
    <path d="M110 96l8 14 16 2-12 12 3 16-15-8-15 8 3-16-12-12 16-2z" fill="${P.parchment}" stroke="none"/>`,
  },
  {
    id: 'angry-goose',
    label: 'Angry Goose',
    alt: 'An angry white goose head with an orange beak and a furrowed brow.',
    icon: `    <path d="M100 210c-8-30 4-52 24-68 12-10 16-20 10-32-8-16 0-34 20-38 22-4 40 12 40 34 0 14-8 24-18 30l-6 4v70z" fill="${P.parchment}"/>
    <path d="M168 92l36 12-36 14z" fill="${P.brass}"/>
    <circle cx="152" cy="80" r="6" fill="${P.ink}" stroke="none"/>
    <path d="M134 66l22 8" stroke-width="7"/>
    <path d="M116 150c18 10 34 8 46-4" fill="none" stroke-width="6"/>`,
  },
  {
    id: 'wifi-router',
    label: 'Wi-Fi Router',
    alt: 'A teal Wi-Fi router with two antennas and signal waves.',
    icon: `    <path d="M92 118c20-18 52-18 72 0" fill="none" stroke="${P.brass}" stroke-width="10"/>
    <path d="M106 132c12-10 32-10 44 0" fill="none" stroke="${P.brass}" stroke-width="10"/>
    <line x1="82" y1="140" x2="66" y2="100"/>
    <circle cx="66" cy="94" r="9" fill="${P.brass}"/>
    <line x1="174" y1="140" x2="190" y2="100"/>
    <circle cx="190" cy="94" r="9" fill="${P.brass}"/>
    <rect x="52" y="138" width="152" height="64" rx="14" fill="${P.teal}"/>
    <circle cx="88" cy="170" r="7" fill="${P.brass}" stroke="none"/>
    <circle cx="112" cy="170" r="7" fill="${P.brass}" stroke="none"/>
    <path d="M150 166h32" stroke-width="7" fill="none"/>`,
  },
  {
    id: 'dumpster-fire',
    label: 'Dumpster Fire',
    alt: 'A teal dumpster with flames rising from the open lid.',
    icon: `    <path d="M70 138h116l-12 76H82z" fill="${P.teal}"/>
    <path d="M128 120c-22-18-18-42 0-64 2 18 14 24 20 38 6-12 4-24 2-32 20 22 24 44 8 58-8 8-20 10-30 0z" fill="${P.oxblood}"/>
    <path d="M128 112c-10-10-8-22 0-34 2 10 8 14 10 22 3-6 2-12 1-16 10 12 12 24 4 30-4 4-10 4-15-2z" fill="${P.brass}" stroke="none"/>
    <rect x="58" y="118" width="140" height="20" rx="5" fill="${P.brass}"/>
    <rect x="110" y="108" width="36" height="12" rx="4" fill="${P.oxblood}"/>
    <circle cx="94" cy="214" r="8" fill="${P.ink}"/>
    <circle cx="162" cy="214" r="8" fill="${P.ink}"/>`,
  },
  {
    id: 'cat-witness',
    label: 'Cat Witness',
    alt: 'A teal cat head with pointed ears, whiskers, and watchful eyes.',
    icon: `    <path d="M78 100L64 48l42 22c14-8 30-8 44 0l42-22-14 52c12 14 18 30 16 48-4 34-30 56-66 56s-62-22-66-56c-2-18 4-34 16-48z" fill="${P.teal}"/>
    <path d="M78 64l10 26-20-12z" fill="${P.oxblood}" stroke="none"/>
    <path d="M178 64l-10 26 20-12z" fill="${P.oxblood}" stroke="none"/>
    <ellipse cx="104" cy="126" rx="15" ry="18" fill="${P.parchment}"/>
    <ellipse cx="152" cy="126" rx="15" ry="18" fill="${P.parchment}"/>
    <ellipse cx="104" cy="128" rx="7" ry="12" fill="${P.ink}" stroke="none"/>
    <ellipse cx="152" cy="128" rx="7" ry="12" fill="${P.ink}" stroke="none"/>
    <path d="M128 146l10 8-10 8-10-8z" fill="${P.brass}"/>
    <path d="M128 162v10M128 172c-6 8-16 8-22 0M128 172c6 8 16 8 22 0" fill="none" stroke-width="6"/>
    <path d="M82 146h-30M84 158l-28 8M174 146h30M172 158l28 8" fill="none" stroke-width="5"/>`,
  },
  {
    id: 'rubber-duck',
    label: 'Rubber Duck',
    alt: 'A yellow rubber duck with an orange beak.',
    icon: `    <path d="M66 172c-14-22-4-48 20-56 6-24 28-40 52-36 20 3 34 19 34 39 0 12-6 22-15 29 22 4 37 18 37 36 0 16-15 28-35 28H98c-18 0-30-16-32-40z" fill="${P.brass}"/>
    <path d="M172 112l32 9-32 12z" fill="${P.oxblood}"/>
    <circle cx="158" cy="98" r="6" fill="${P.ink}" stroke="none"/>
    <path d="M100 148c18 12 38 10 52-2" fill="none" stroke-width="6"/>`,
  },
  {
    id: 'banana',
    label: 'Banana',
    alt: 'A curved yellow banana with a dark tip.',
    icon: `    <path d="M72 70c8 62 44 100 108 112-30 24-80 20-110-14C44 136 44 96 72 70z" fill="${P.brass}"/>
    <path d="M72 70l-8-14" stroke-width="10" fill="none"/>
    <path d="M180 182l10-4" stroke-width="10" fill="none"/>
    <path d="M88 92c6 44 34 72 78 84" fill="none" stroke-width="5"/>`,
  },
  {
    id: 'tiny-car',
    label: 'Tiny Car',
    alt: 'A small red car with teal windows and round wheels.',
    icon: `    <path d="M42 158c0-12 10-22 24-22h18l18-26c6-8 14-12 24-12h28c10 0 19 5 25 14l16 24h4c12 0 22 10 22 22v10H42z" fill="${P.oxblood}"/>
    <path d="M96 136h70l-14-20c-4-6-9-8-16-8h-24c-6 0-11 3-15 8z" fill="${P.teal}"/>
    <circle cx="84" cy="170" r="22" fill="${P.ink}"/>
    <circle cx="84" cy="170" r="9" fill="${P.brass}" stroke="none"/>
    <circle cx="178" cy="170" r="22" fill="${P.ink}"/>
    <circle cx="178" cy="170" r="9" fill="${P.brass}" stroke="none"/>
    <circle cx="210" cy="150" r="7" fill="${P.brass}" stroke="none"/>`,
  },
  {
    id: 'wifi-ghost',
    label: 'Wi-Fi Ghost',
    alt: 'A pale ghost with a teal Wi-Fi symbol on its chest.',
    icon: `    <path d="M82 206V132C82 102 102 78 128 78C154 78 174 102 174 132V206L159 194L144 206L128 194L113 206L98 194L82 206Z" fill="${P.parchment}"/>
    <path d="M106 150c12-12 32-12 44 0" fill="none" stroke="${P.teal}" stroke-width="10"/>
    <path d="M118 164c6-5 14-5 20 0" fill="none" stroke="${P.teal}" stroke-width="10"/>
    <circle cx="128" cy="176" r="6" fill="${P.teal}" stroke="none"/>
    <circle cx="112" cy="110" r="7" fill="${P.ink}" stroke="none"/>
    <circle cx="144" cy="110" r="7" fill="${P.ink}" stroke="none"/>`,
  },
  {
    id: 'pizza-slice',
    label: 'Pizza Slice',
    alt: 'A triangular pizza slice with a crust and pepperoni.',
    icon: `    <path d="M58 84c46-24 94-24 140 0l-62 132c-4 9-12 9-16 0z" fill="${P.brass}"/>
    <path d="M58 84c46-24 94-24 140 0l-8 20c-40-18-84-18-124 0z" fill="${P.oxblood}"/>
    <circle cx="108" cy="128" r="12" fill="${P.oxblood}" stroke="none"/>
    <circle cx="150" cy="116" r="10" fill="${P.oxblood}" stroke="none"/>
    <circle cx="132" cy="164" r="11" fill="${P.oxblood}" stroke="none"/>
    <circle cx="120" cy="196" r="7" fill="${P.oxblood}" stroke="none"/>`,
  },
  {
    id: 'gavel',
    label: 'Gavel',
    alt: 'A wooden judge gavel with a brass mallet head and a sound block.',
    icon: `    <rect x="82" y="222" width="92" height="16" rx="8" fill="${P.teal}"/>
    <g transform="rotate(-35 128 128)">
      <rect x="64" y="86" width="128" height="46" rx="16" fill="${P.brass}"/>
      <rect x="118" y="120" width="20" height="108" rx="9" fill="${P.oxblood}"/>
      <rect x="88" y="86" width="10" height="46" rx="5" fill="${P.oxblood}" stroke="none"/>
      <rect x="158" y="86" width="10" height="46" rx="5" fill="${P.oxblood}" stroke="none"/>
    </g>`,
  },
  {
    id: 'friendly-alien',
    label: 'Friendly Alien',
    alt: 'A smiling green alien head with antennae and big eyes.',
    icon: `    <path d="M94 62L82 34M162 62l14-28" fill="none" stroke-width="7"/>
    <circle cx="80" cy="28" r="9" fill="${P.brass}"/>
    <circle cx="178" cy="28" r="9" fill="${P.brass}"/>
    <path d="M128 54c38 0 68 28 68 66 0 38-30 64-68 64s-68-26-68-64c0-38 30-66 68-66z" fill="${P.green}"/>
    <ellipse cx="104" cy="116" rx="16" ry="21" fill="${P.ink}" stroke="none"/>
    <ellipse cx="152" cy="116" rx="16" ry="21" fill="${P.ink}" stroke="none"/>
    <circle cx="109" cy="109" r="5" fill="${P.cream}" stroke="none"/>
    <circle cx="157" cy="109" r="5" fill="${P.cream}" stroke="none"/>
    <path d="M104 148c14 16 34 16 48 0" fill="none" stroke-width="6"/>`,
  },
];

function escapeXml(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function renderSvg(exhibit) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256" role="img">
  <title>${escapeXml(exhibit.label)}</title>
  <desc>${escapeXml(exhibit.alt)}</desc>
  <circle cx="128" cy="128" r="116" fill="${P.parchment}" stroke="${P.ink}" stroke-width="10"/>
  <g stroke="${P.ink}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round">
${exhibit.icon}
  </g>
</svg>
`;
}

await mkdir(OUT_DIR, { recursive: true });

for (const exhibit of EXHIBITS) {
  const svg = renderSvg(exhibit);
  const bytes = Buffer.byteLength(svg, 'utf8');
  if (bytes >= MAX_BYTES) {
    throw new Error(`${exhibit.id}.svg is ${bytes} bytes, exceeds ${MAX_BYTES}`);
  }
  const target = path.join(OUT_DIR, `${exhibit.id}.svg`);
  await writeFile(target, svg, 'utf8');
  console.log(`wrote ${path.relative(process.cwd(), target)} (${bytes} bytes)`);
}

console.log(`Generated ${EXHIBITS.length} exhibit SVGs in ${OUT_DIR}`);