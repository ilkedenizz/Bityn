import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ASSETS_DIR = path.resolve(process.cwd(), 'assets');
fs.mkdirSync(ASSETS_DIR, { recursive: true });

// BITYN BrandMark 3x3 contribution matrix (matches src/components/layout/BrandMark.tsx)
const ICON_ONLY_SVG = `
<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024" fill="none">
  <rect width="1024" height="1024" fill="#11131C"/>
  <rect x="112" y="112" width="800" height="800" rx="220" fill="#7B6EF6"/>
  <rect x="268" y="268" width="128" height="128" rx="34" fill="#FFFFFF"/>
  <rect x="448" y="268" width="128" height="128" rx="34" fill="#D5CEFF"/>
  <rect x="628" y="268" width="128" height="128" rx="34" fill="#9A8EFF" opacity="0.65"/>

  <rect x="268" y="448" width="128" height="128" rx="34" fill="#FFFFFF"/>
  <rect x="448" y="448" width="128" height="128" rx="34" fill="#FFFFFF"/>
  <rect x="628" y="448" width="128" height="128" rx="34" fill="#6EE7B7"/>

  <rect x="268" y="628" width="128" height="128" rx="34" fill="#D5CEFF"/>
  <rect x="448" y="628" width="128" height="128" rx="34" fill="#6EE7B7" opacity="0.82"/>
  <rect x="628" y="628" width="128" height="128" rx="34" fill="#34D399"/>
</svg>
`;

// Adaptive icon foreground: sits cleanly inside the central 66% safe zone (108dp canvas / 66dp safe)
const ICON_FOREGROUND_SVG = `
<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024" fill="none">
  <rect x="252" y="252" width="520" height="520" rx="146" fill="#7B6EF6"/>
  <rect x="352" y="352" width="84" height="84" rx="24" fill="#FFFFFF"/>
  <rect x="470" y="352" width="84" height="84" rx="24" fill="#D5CEFF"/>
  <rect x="588" y="352" width="84" height="84" rx="24" fill="#9A8EFF" opacity="0.65"/>

  <rect x="352" y="470" width="84" height="84" rx="24" fill="#FFFFFF"/>
  <rect x="470" y="470" width="84" height="84" rx="24" fill="#FFFFFF"/>
  <rect x="588" y="470" width="84" height="84" rx="24" fill="#6EE7B7"/>

  <rect x="352" y="588" width="84" height="84" rx="24" fill="#D5CEFF"/>
  <rect x="470" y="588" width="84" height="84" rx="24" fill="#6EE7B7" opacity="0.82"/>
  <rect x="588" y="588" width="84" height="84" rx="24" fill="#34D399"/>
</svg>
`;

const ICON_BACKGROUND_SVG = `
<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024" fill="none">
  <rect width="1024" height="1024" fill="#11131C"/>
</svg>
`;

function createSplashSvg({ bg, accent, titleColor, subtitleColor }) {
  return `
<svg xmlns="http://www.w3.org/2000/svg" width="2732" height="2732" viewBox="0 0 2732 2732" fill="none">
  <rect width="2732" height="2732" fill="${bg}"/>
  <g transform="translate(1156, 1116)">
    <rect x="0" y="0" width="420" height="420" rx="116" fill="${accent}"/>
    <rect x="82" y="82" width="66" height="66" rx="18" fill="#FFFFFF"/>
    <rect x="177" y="82" width="66" height="66" rx="18" fill="#D5CEFF"/>
    <rect x="272" y="82" width="66" height="66" rx="18" fill="#9A8EFF" opacity="0.65"/>

    <rect x="82" y="177" width="66" height="66" rx="18" fill="#FFFFFF"/>
    <rect x="177" y="177" width="66" height="66" rx="18" fill="#FFFFFF"/>
    <rect x="272" y="177" width="66" height="66" rx="18" fill="#6EE7B7"/>

    <rect x="82" y="272" width="66" height="66" rx="18" fill="#D5CEFF"/>
    <rect x="177" y="272" width="66" height="66" rx="18" fill="#6EE7B7" opacity="0.82"/>
    <rect x="272" y="272" width="66" height="66" rx="18" fill="#34D399"/>
  </g>
  <text x="1366" y="1645" text-anchor="middle" fill="${titleColor}" font-family="Segoe UI, Inter, Arial, sans-serif" font-size="96" font-weight="800" letter-spacing="10">BITYN</text>
  <text x="1366" y="1715" text-anchor="middle" fill="${subtitleColor}" font-family="Segoe UI, Inter, Arial, sans-serif" font-size="38" font-weight="500" letter-spacing="2">Build. Improve. Track. Your Next.</text>
</svg>
`;
}

const SPLASH_DARK_SVG = createSplashSvg({
  bg: '#11131C',
  accent: '#7B6EF6',
  titleColor: '#F1F3FA',
  subtitleColor: '#9CA4BF',
});

const SPLASH_LIGHT_SVG = createSplashSvg({
  bg: '#F6F4EF',
  accent: '#5B4CE6',
  titleColor: '#1A1D2A',
  subtitleColor: '#595F76',
});

async function writePng(svg, filename, size) {
  const outPath = path.join(ASSETS_DIR, filename);
  await sharp(Buffer.from(svg)).resize(size, size).png({ compressionLevel: 9 }).toFile(outPath);
  console.log(`Generated ${path.relative(process.cwd(), outPath)} (${size}x${size})`);
}

await writePng(ICON_ONLY_SVG, 'icon-only.png', 1024);
await writePng(ICON_FOREGROUND_SVG, 'icon-foreground.png', 1024);
await writePng(ICON_BACKGROUND_SVG, 'icon-background.png', 1024);
await writePng(SPLASH_LIGHT_SVG, 'splash.png', 2732);
await writePng(SPLASH_DARK_SVG, 'splash-dark.png', 2732);
