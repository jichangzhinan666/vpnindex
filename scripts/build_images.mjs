// 把 source/snapshots 的截图压缩成 webp（页面用 1200 宽，点开看原尺寸），并生成分享图。source/ 只读，不直接公开。
import { mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import sharp from 'sharp';
mkdirSync('build/snapshots', { recursive: true });
await Promise.all(readdirSync('source/snapshots').filter((f) => f.endsWith('.png')).map(async (f) => {
  const src = `source/snapshots/${f}`, name = f.replace('.png', '');
  const i = await sharp(src).resize(1200).webp({ quality: 82 }).toFile(`build/snapshots/${name}.webp`);
  const full = await sharp(src).webp({ quality: 88 }).toFile(`build/snapshots/${name}-full.webp`);
  console.log(`${f} ${Math.round(statSync(src).size / 1024)}KB → ${Math.round(i.size / 1024)}KB ${i.width}×${i.height}，原尺寸 ${Math.round(full.size / 1024)}KB ${full.width}×${full.height}`);
}));
// 全站背景：宽屏用整图，手机裁出地球边缘与山影的竖幅
mkdirSync('build/bg', { recursive: true });
const bg = 'source/background/globe.webp';
for (const i of await Promise.all([sharp(bg).webp({ quality: 74 }).toFile('build/bg/globe.webp'), sharp(bg).extract({ left: 760, top: 0, width: 560, height: 941 }).webp({ quality: 70 }).toFile('build/bg/globe-tall.webp')])) console.log(`背景 ${i.width}×${i.height} ${Math.round(i.size / 1024)}KB`);
const site = JSON.parse(readFileSync('data/site.json', 'utf8'));
await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><rect width="1200" height="630" fill="#fff"/><rect width="1200" height="20" fill="#111"/><g font-family="Microsoft YaHei, PingFang SC, Noto Sans CJK SC, sans-serif" fill="#111"><text x="80" y="170" font-size="64" font-weight="900">${site.name}</text><text x="80" y="330" font-size="76" font-weight="900">机场推荐与选购指南</text><text x="80" y="430" font-size="38" fill="#4b5563">套餐对比、测速资料与代理知识</text><text x="80" y="550" font-size="30" fill="#6b7280">${site.tagline}　每个数字都标明来源</text></g></svg>`)).png().toFile('build/og.png');
