# vpnindex.blog

机场资料解读站的本地静态版本。未发布；发布闸门 G1–G9 均未通过，所有页面为 noindex。

## 命令

```
npm install
npm run build      # 抽取资料 → 压缩截图 → 生成 dist/
npm run check      # 并行执行 C1、C3、C5–C10、C12、C13、C15–C18 与资料复核
npm run preview    # 默认 http://localhost:4391/
```

`npm run data` 单独执行 C2（抽取并与手工录入核对）。C11、C14 需要人工检查。

## 目录

| 目录 | 内容 |
|---|---|
| `source/` | 资料库原件、单独补充的品牌 MD（U1S1）、6 张截图与背景图 `background/globe.webp`。只读，不进入 `dist/` |
| `data/` | `verified-base.json` 手工录入；`brands.json`、`source-fields.json`、`stats.json` 由脚本生成，不要手改 |
| `content/` | 文章与页面 |
| `templates/`、`styles/`、`tools/` | 模板、样式、工具脚本 |
| `scripts/` | 抽取、核对、构建与测试 |
| `reports/` | 验收、差异、字数、事实追踪 |
| `audit/` | 内容升级前后审计、资料冲突、发布清单、截图 |

品牌卡片的文案（定位、推荐理由、适合与谨慎人群、优惠码适用的套餐和周期）写在 `data/cards.json`，价格仍由 `brands.json` 生成，合成逻辑在 `scripts/card_model.mjs`。四大专题在 `content/topics/`，常见问题写在各篇开头的 `faq` 字段，页面与 FAQPage 结构化数据用同一份。C17 检查卡片，C18 检查专题。

常改的数据：`relations.json` 自营品牌（写进 `owned` 后全站显示“自营品牌”）；`changelog.json` 更新日志；`sources.json` 外部来源，外链必须先登记；`discrepancies.json` 资料矛盾。

## 从 GitHub 克隆后

仓库不含 `source/`、`audit/`、`reports/`，以及 `data/` 中的 `source-fields.json`、`verified-base.json`、`evidence.json`，它们只留在编辑的电脑上。克隆后用 `npm ci` 和 `npm run site` 生成 `dist/`；部署平台的构建命令也用 `npm run site`。`npm run build` 与 `npm run check` 需要上述文件，只能在编辑的电脑上运行。`build/` 里的图片由 `npm run images` 生成，随仓库提交。

## 写文章时

段落或表格行末尾用 `[[…]]` 标注数字的依据，构建时不会显示为正文：

| 写法 | 含义 |
|---|---|
| `L219`、`L219-222` | 资料库行号；`L4001` 起是补充的品牌 MD，`L4035` 即 U1S1 文件第 35 行 |
| `S:lingdong` | `data/snapshots.json` 中的截图 |
| `N:claude` | `data/stats.json` 中的统计数 |
| `=20/100` | 计算式，式中的数字也必须有出处 |
| `Q:150` | 说明性数字，例如假设的用量 |
| `E:mdn-proxy` | `data/sources.json` 或 `evidence.json` 中的来源 |

正文里有任何阿拉伯数字找不到依据，`npm run check` 会报错。

品牌页用 `layout: brand.njk`：正文只写编辑观察，套餐、条款、测速和矛盾由数据生成。

## 资料库更新后

替换 `source/` 中的 MD，运行 `npm run build`。脚本会列出与 `verified-base.json` 不同的字段；确认后再改录入，并把差异写入 `data/discrepancies.json`。行号变化时，文章中的依据也要更新，`npm run check` 会指出失效的位置。

补充一家新品牌：把它的 MD 放进 `source/`（文件名不要以“机场资料库”开头），在 `verified-base.json` 手工录入一条，再写 `content/brands/<slug>.md`。行号由 `scripts/source_lines.mjs` 按文件名顺序分配，依次为 `L4001`、`L5001`；新文件要排在已有的后面，否则旧行号会移位。

## 发布前

`data/gates.json` 的各项全部改为 `true`，且 `data/site.json` 的 `released` 改为 `true`，页面才会去掉 noindex 并进入 sitemap。同时填写 `publishedDate`。

`SIMULATE_RELEASE=1` 只供 C16 在临时目录里检查放行后的索引配置，不要用来生成 `dist/`。发布步骤见 `audit/release-checklist.md`。
