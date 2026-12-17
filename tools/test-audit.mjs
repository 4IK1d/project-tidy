// 审核模块自检：造几个违规排布，确认能被抓到并被修正
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const Audit = require('../proto/engine/audit.js');

const surface = { surfaceY: 373, left: 10, right: 384, bottom: 830 };
const items = [
  { id: 0, type: 'bread', x: 200, y: 500, spriteW: 80, spriteH: 50, scale: 1 },   // 正常
  { id: 1, type: 'bread', x: 200, y: 300, spriteW: 80, spriteH: 50, scale: 1 },   // 悬空
  { id: 2, type: 'pot',   x: 420, y: 500, spriteW: 70, spriteH: 60, scale: 1 },   // 出右界
  { id: 3, type: 'kettle',x: 200, y: 860, spriteW: 60, spriteH: 55, scale: 1 },   // 掉出桌沿
];
const report = Audit.run(items, surface);
console.log('审核结果 ok =', report.ok, '违规', report.violations.length, '件');
for (const v of report.violations) console.log(' -', v.id, v.type, v.rule, '|', v.reason, '| fix:', v.fix);

const moved = Audit.fix(items, surface, report);
const after = Audit.run(items, surface);
console.log('修正', moved, '件；修正后 ok =', after.ok, '剩余违规', after.violations.length);
