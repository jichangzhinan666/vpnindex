// 资料原文按行合并。主资料库从 L1 开始；补充的单品牌 MD 依文件名排列，依次从 L4001、L5001…开始，所以补充资料不会改动原有行号。
import { readFileSync, readdirSync } from 'node:fs';
const read = (f) => readFileSync('source/' + f, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/);
const all = readdirSync('source').filter((f) => f.endsWith('.md')).sort(), main = all.find((f) => f.startsWith('机场资料库'));
export const files = [main, ...all.filter((f) => f !== main)];
export const lines = read(main);
files.slice(1).forEach((f, i) => { const base = 4000 + i * 1000, add = read(f); if (lines.length > base || add.length > 1000) throw new Error('资料行号重叠：' + f); while (lines.length < base) lines.push(''); lines.push(...add); });
