// 并行执行全部自动检查；完整输出写入 reports/check-output.txt
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const jobs = { 'C1/C3': ['scripts/check_plans.mjs'], C5: ['scripts/test_tool.js', 'dist/tools/index.html'], C6: ['scripts/count_articles.mjs'], 'C7–C15': ['scripts/check_site.mjs'], C13: ['scripts/trace_facts.mjs'], C17: ['scripts/check_cards.mjs'], C18: ['scripts/check_topics.mjs'], C19: ['scripts/build_readme.mjs', '--check'], C16: ['scripts/check_release.mjs'], 复核: ['scripts/write_conflicts.mjs'] };
const out = await Promise.all(Object.entries(jobs).map(([k, a]) => new Promise((r) => { let s = ''; const p = spawn(process.execPath, a); p.stdout.on('data', (d) => { s += d; }); p.stderr.on('data', (d) => { s += d; }); p.on('close', (c) => r({ k, c, s })); })));
writeFileSync('reports/check-output.txt', out.map((o) => `===== ${o.k}（退出码 ${o.c}）=====\n${o.s}`).join('\n'));
for (const o of out) console.log(`===== ${o.k} ${o.c ? '未通过' : '通过'}\n${o.c || o.k !== 'C5' ? o.s.trim() : o.s.trim().split('\n').slice(-2).join('\n')}`);
process.exitCode = out.some((o) => o.c) ? 1 : 0;
