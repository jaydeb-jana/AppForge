const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const svgLogo = Buffer.from(`
<svg width="512" height="512" viewBox="0 0 512 512" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="512" height="512" rx="128" fill="url(#grad)" />
  <defs>
    <linearGradient id="grad" x1="0" y1="0" x2="512" y2="512" gradientUnits="userSpaceOnUse">
      <stop stop-color="#3B82F6" />
      <stop offset="1" stop-color="#1D4ED8" />
    </linearGradient>
  </defs>
  <circle cx="256" cy="256" r="140" stroke="white" stroke-width="20" stroke-opacity="0.9" fill="none" />
  <ellipse cx="256" cy="256" rx="70" ry="140" stroke="white" stroke-width="20" stroke-opacity="0.9" fill="none" />
  <line x1="116" y1="256" x2="396" y2="256" stroke="white" stroke-width="20" stroke-opacity="0.9" stroke-linecap="round" />
  <circle cx="256" cy="256" r="30" fill="#60A5FA" />
</svg>
`);

const sizes = {
  'mipmap-mdpi': 48,
  'mipmap-hdpi': 72,
  'mipmap-xhdpi': 96,
  'mipmap-xxhdpi': 144,
  'mipmap-xxxhdpi': 192,
  'drawable': 512
};

async function run() {
  for (const [folder, size] of Object.entries(sizes)) {
    const dir = path.join(__dirname, '..', 'template', 'res', folder);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const filename = folder === 'drawable' ? 'splash_logo.png' : 'ic_launcher.png';
    await sharp(svgLogo).resize(size, size).png().toFile(path.join(dir, filename));
  }
  console.log('Default launcher icons generated successfully!');
}
run().catch(console.error);
