// Resolve xlsx from global install or local
let XLSX;
try {
  XLSX = require('xlsx');
} catch (e) {
  // Try global npm path (Windows)
  const globalPaths = [
    require('path').join(process.env.APPDATA || '', 'npm/node_modules'),
    require('path').join(process.env.HOME || '', '.node_modules'),
  ];
  for (const gp of globalPaths) {
    try {
      XLSX = require(require('path').join(gp, 'xlsx'));
      break;
    } catch (_) {}
  }
  if (!XLSX) throw new Error('xlsx not found. Install: npm install -g xlsx');
}

const path = require('path');
const fs = require('fs');

// ============================================================
// Douyin Private Messages Extractor & Contact Info Parser
// ============================================================
// Usage: node extract-and-save.js <input-json-file> [--days=N] [--output=path]
//   input-json-file: JSON file with extracted messages
//   --days=N: filter messages from last N days (default: all)
//   --output: output Excel path (default: ./douyin-messages.xlsx)
//
// Input JSON format:
// {
//   "account": { "nickname": "...", "douyin_id": "..." },
//   "conversations": [
//     {
//       "tab": "全部|朋友私信|陌生人私信|群消息",
//       "partner": "对方昵称",
//       "messages": [
//         { "time": "2026-05-05 10:30", "type": "文字|图片|视频|...", "content": "..." }
//       ]
//     }
//   ]
// }
// ============================================================

function extractContacts(text) {
  const found = [];
  if (!text) return '';

  const rules = [
    // Chinese mobile: 1[3-9]xxxxxxxxx
    { pattern: /1[3-9]\d{9}/g, prefix: '手机:' },
    // Landline: 0xxx-xxxxxxx, 0xx-xxxxxxxx, 0xxxxxxxxxx
    { pattern: /0\d{2,4}[-\s]?\d{7,8}/g, prefix: '固话:' },
    // 400/800 hotline
    { pattern: /[48]00[-\s]?\d{3,4}[-\s]?\d{4}/g, prefix: '热线:' },
    // Email
    { pattern: /[\w.\-+]+@[\w\-]+(\.[\w\-]+)+/g, prefix: '邮箱:' },
  ];

  for (const { pattern, prefix } of rules) {
    const matches = text.match(pattern);
    if (matches) {
      found.push(...matches.map(m => prefix + m));
    }
  }

  // WeChat ID patterns
  const wechatPatterns = [
    /(?:微信|微信号|WeChat|wechat|VX|vx|WX|wx)\s*[:：]\s*[\w\-]{5,25}/gi,
    /加(?:我)?(?:微信|VX|vx|WX|wx)\s*[:：]?\s*([\w\-]{5,25})/gi,
  ];
  for (const p of wechatPatterns) {
    const matches = text.match(p);
    if (matches) {
      found.push(...matches.map(m => '微信:' + m.replace(/\s*[:：]\s*/, ':')));
    }
  }

  // QQ number patterns
  const qqPatterns = [
    /(?:QQ|qq|Qq)\s*[:：]\s*\d{5,13}/g,
    /(?:加|联系)(?:我)?(?:QQ|qq)\s*[:：]?\s*(\d{5,13})/gi,
  ];
  for (const p of qqPatterns) {
    const matches = text.match(p);
    if (matches) {
      found.push(...matches.map(m => 'QQ:' + m.replace(/\s*[:：]\s*/, ':')));
    }
  }

  // Deduplicate
  return [...new Set(found)].join('; ');
}

function parseArgs() {
  const args = process.argv.slice(2);
  if (args.length < 1) {
    console.error('Usage: node extract-and-save.js <input-json> [--days=N] [--output=path]');
    process.exit(1);
  }

  const inputFile = args[0];
  let daysFilter = null;
  let outputPath = path.join(process.cwd(), 'douyin-messages.xlsx');

  for (let i = 1; i < args.length; i++) {
    if (args[i].startsWith('--days=')) {
      daysFilter = parseInt(args[i].split('=')[1], 10);
    } else if (args[i].startsWith('--output=')) {
      outputPath = args[i].split('=').slice(1).join('=');
    }
  }

  return { inputFile, daysFilter, outputPath };
}

function filterByDays(conversations, days) {
  if (!days) return conversations;

  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - days);
  cutoff.setHours(0, 0, 0, 0);

  const filtered = [];
  for (const conv of conversations) {
    const filteredMsgs = conv.messages.filter(msg => {
      if (!msg.time) return false;
      // Parse various time formats
      const parsed = parseTime(msg.time);
      return parsed && parsed >= cutoff;
    });
    if (filteredMsgs.length > 0) {
      filtered.push({ ...conv, messages: filteredMsgs });
    }
  }
  return filtered;
}

function parseTime(timeStr) {
  if (!timeStr) return null;

  // "2026-05-05 10:30" or "2026-05-05 10:30:00"
  let m = timeStr.match(/^(\d{4})-(\d{1,2})-(\d{1,2})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (m) {
    return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0));
  }

  // "昨天 10:12", "凌晨 00:23", "星期六 01:11"
  const now = new Date();
  if (timeStr.includes('昨天')) {
    m = timeStr.match(/昨天\s+(\d{1,2}):(\d{2})/);
    if (m) {
      const d = new Date(now);
      d.setDate(d.getDate() - 1);
      d.setHours(+m[1], +m[2], 0, 0);
      return d;
    }
  }
  if (timeStr.includes('今天') || timeStr.includes('凌晨')) {
    m = timeStr.match(/(?:今天|凌晨)\s+(\d{1,2}):(\d{2})/);
    if (m) {
      const d = new Date(now);
      d.setHours(+m[1], +m[2], 0, 0);
      return d;
    }
  }

  // Relative days: "星期X HH:MM", "周X HH:MM"
  m = timeStr.match(/(?:星期[一二三四五六日天]|周[一二三四五六日天])\s+(\d{1,2}):(\d{2})/);
  if (m) {
    const dayNames = ['日', '一', '二', '三', '四', '五', '六'];
    const targetDay = timeStr.match(/[一二三四五六日天]/)?.[0];
    const targetIdx = targetDay ? (targetDay === '天' ? 0 : dayNames.indexOf(targetDay)) : -1;
    if (targetIdx >= 0) {
      const d = new Date(now);
      const currentDay = d.getDay();
      let diff = targetIdx - currentDay;
      if (diff > 0) diff -= 7; // Previous occurrence
      d.setDate(d.getDate() + diff);
      d.setHours(+m[1], +m[2], 0, 0);
      return d;
    }
  }

  // Try direct Date parse
  const d = new Date(timeStr);
  if (!isNaN(d.getTime())) return d;

  return null;
}

// ============ Main ============

function main() {
  const { inputFile, daysFilter, outputPath } = parseArgs();

  const raw = JSON.parse(fs.readFileSync(inputFile, 'utf-8'));
  const account = raw.account || {};
  let conversations = raw.conversations || [];

  // Filter by days
  const allCount = conversations.reduce((s, c) => s + c.messages.length, 0);
  conversations = filterByDays(conversations, daysFilter);
  const filteredCount = conversations.reduce((s, c) => s + c.messages.length, 0);

  // Sheet 1: Overview
  const now = new Date();
  const overviewData = [
    ['抖音私信数据导出'],
    ['导出时间', now.toLocaleString('zh-CN')],
    ['账号昵称', account.nickname || '未知'],
    ['抖音号', account.douyin_id || '未知'],
    ['关注数', account.following || ''],
    ['粉丝数', account.followers || ''],
    ['获赞数', account.likes || ''],
    [''],
    ['筛选条件', daysFilter ? `最近 ${daysFilter} 天` : '全部时间'],
    ['筛选后消息数', filteredCount],
    ['原始消息总数', allCount],
    [''],
    ['私信统计'],
    ['分类', '对话数', '消息数'],
  ];

  const tabs = {};
  for (const conv of conversations) {
    if (!tabs[conv.tab]) tabs[conv.tab] = { convs: 0, msgs: 0 };
    tabs[conv.tab].convs++;
    tabs[conv.tab].msgs += conv.messages.length;
  }
  for (const [tab, stats] of Object.entries(tabs)) {
    overviewData.push([tab, stats.convs, stats.msgs]);
  }

  const ws1 = XLSX.utils.aoa_to_sheet(overviewData);
  ws1['!cols'] = [{ wch: 20 }, { wch: 25 }, { wch: 15 }];

  // Sheet 2: All messages (flattened)
  const messageRows = [['序号', '消息分类', '对话对象', '时间', '消息类型', '消息内容', '联系方式']];
  let idx = 1;
  for (const conv of conversations) {
    for (const msg of conv.messages) {
      messageRows.push([
        idx++, conv.tab, conv.partner,
        msg.time, msg.type, msg.content,
        extractContacts(msg.content)
      ]);
    }
  }
  const ws2 = XLSX.utils.aoa_to_sheet(messageRows);
  ws2['!cols'] = [{ wch: 6 }, { wch: 10 }, { wch: 28 }, { wch: 20 }, { wch: 14 }, { wch: 60 }, { wch: 36 }];

  // Sheet 3: Contacts summary (only rows with detected contacts)
  const contactRows = [['序号', '对话对象', '时间', '消息内容', '检测到的联系方式']];
  let cIdx = 1;
  for (const conv of conversations) {
    for (const msg of conv.messages) {
      const contacts = extractContacts(msg.content);
      if (contacts) {
        contactRows.push([cIdx++, conv.partner, msg.time, msg.content, contacts]);
      }
    }
  }
  const ws3 = XLSX.utils.aoa_to_sheet(contactRows.length > 1 ? contactRows : [['无检测到的联系方式']]);
  ws3['!cols'] = [{ wch: 6 }, { wch: 28 }, { wch: 20 }, { wch: 60 }, { wch: 36 }];

  // Sheet 4: By conversation
  const convData = [];
  for (const conv of conversations) {
    convData.push(['对话对象', conv.partner]);
    convData.push(['消息分类', conv.tab]);
    convData.push(['消息数', conv.messages.length]);
    convData.push(['时间', '类型', '内容', '联系方式']);
    for (const msg of conv.messages) {
      convData.push([msg.time, msg.type, msg.content, extractContacts(msg.content)]);
    }
    convData.push(['']);
    convData.push(['']);
  }
  const ws4 = XLSX.utils.aoa_to_sheet(convData);
  ws4['!cols'] = [{ wch: 22 }, { wch: 16 }, { wch: 70 }, { wch: 36 }];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws1, '概览');
  XLSX.utils.book_append_sheet(wb, ws2, '全部消息');
  XLSX.utils.book_append_sheet(wb, ws3, '联系方式汇总');
  XLSX.utils.book_append_sheet(wb, ws4, '按对话查看');

  XLSX.writeFile(wb, outputPath);
  console.log(JSON.stringify({
    status: 'ok',
    output: outputPath,
    account: account.nickname,
    totalMessages: allCount,
    filteredMessages: filteredCount,
    conversations: conversations.length,
    contactsFound: contactRows.length - 1,
    filterDays: daysFilter || 'all'
  }, null, 2));
}

main();
