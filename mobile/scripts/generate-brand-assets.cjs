/* Render the existing logo vector into the web and mobile icon variants. */
const fs = require('node:fs/promises');
const path = require('node:path');
const sharp = require('sharp');
const { setIconAsync } = require('@expo/prebuild-config/build/plugins/icons/withAndroidIcons');

async function main() {
  const root = path.resolve(__dirname, '../..');
  const mobile = path.join(root, 'mobile');
  const logo = await fs.readFile(path.join(root, 'public/planforio.svg'), 'utf8');
  const square = logo.replace(/<rect\b[^>]*\/>/, '<rect width="64" height="64" fill="#18181b"/>');
  const mark = logo.match(/<path\b[^>]*\/>/g).join('\n');
  // Preserve the adaptive foreground's inset within the Android launcher mask.
  const adaptive = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><g transform="translate(${64 / 9} ${64 / 9}) scale(${7 / 9})">${mark}</g></svg>`;
  for (const [file, size, svg] of [
    ['app/icon.png', 64, logo],
    ['app/apple-icon.png', 180, square],
    ['public/icon-192.png', 192, square],
    ['public/icon.png', 512, square],
    ['mobile/assets/brand.png', 96, logo],
    ['mobile/assets/icon.png', 1024, square],
    ['mobile/assets/adaptive-icon.png', 1024, adaptive],
  ]) {
    await sharp(Buffer.from(svg), { density: 72 * size / 64 }).resize(size, size).png().toFile(path.join(root, file));
  }
  await setIconAsync(mobile, {
    icon: path.join(mobile, 'assets/icon.png'),
    foregroundImage: path.join(mobile, 'assets/adaptive-icon.png'),
    monochromeImage: path.join(mobile, 'assets/monochrome-icon.png'),
    backgroundColor: '#18181b',
    isAdaptive: true,
  });
}

main().catch(error => { console.error(error); process.exitCode = 1; });
