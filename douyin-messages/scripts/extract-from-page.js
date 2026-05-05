// Extract Douyin messages directly from the browser page.
// Called via: playwright-cli run-code --filename="<this-file>"
// Outputs JSON to stdout.

async function extract(page) {
  const conversations = [];
  const wait = ms => new Promise(r => setTimeout(r, ms));

  // --- Helper: click element by text match in grid ---
  async function clickGridcell(text) {
    const cells = await page.locator('[role="gridcell"]').all();
    for (const cell of cells) {
      const t = await cell.textContent();
      if (t && t.includes(text)) {
        await cell.click();
        await wait(800);
        return true;
      }
    }
    return false;
  }

  // --- Helper: extract current conversation detail ---
  async function extractDetail() {
    // Grab all visible text from the chat detail area
    const text = await page.evaluate(() => {
      const main = document.querySelector('[class*="chat-container"]');
      if (!main) return '';
      // Remove sidebar/settings/input area noise
      const clone = main.cloneNode(true);
      const noise = clone.querySelectorAll('nav, [class*="sidebar"], [class*="input"], [class*="send"], button');
      noise.forEach(n => n.remove());
      return clone.textContent?.replace(/\s{3,}/g, '\n').trim() || '';
    });
    return text;
  }

  // --- Helper: get conversation list from current tab ---
  async function getConversationList() {
    await wait(500);
    return page.evaluate(() => {
      const cells = document.querySelectorAll('[role="gridcell"]');
      const items = [];
      for (const cell of cells) {
        const t = cell.textContent?.trim() || '';
        if (!t || t.includes('没有更多')) continue;
        // Format: "昵称 时间 最后一条消息预览"
        items.push(t.substring(0, 200));
      }
      return items;
    });
  }

  // --- Helper: click tab by name ---
  async function clickTab(name) {
    const tabs = await page.locator('[class*="tabs"], [role="tablist"]').first()
      .locator('[role="tab"], [class*="tab"]').all();
    for (const tab of tabs) {
      const t = await tab.textContent();
      if (t && t.includes(name)) {
        await tab.click();
        await wait(600);
        return true;
      }
    }
    return false;
  }

  // --- Helper: try clicking "加载" to load more messages ---
  async function clickLoadMore() {
    try {
      const btn = page.locator('button:has-text("加载"), [role="button"]:has-text("加载")').first();
      if (await btn.isVisible({ timeout: 300 }).catch(() => false)) {
        await btn.click();
        await wait(1000);
        return true;
      }
    } catch (_) {}
    return false;
  }

  // --- Main extraction ---
  const tabs = ['全部', '朋友私信', '陌生人私信', '群消息'];

  for (const tabName of tabs) {
    if (tabName !== '全部') {
      await clickTab(tabName);
    }

    const convList = await getConversationList();
    if (convList.length === 0) continue;

    for (const convPreview of convList) {
      // Parse partner name from preview (first segment before time-like pattern)
      const partner = convPreview.split(/\s+\d{1,2}[:\-/]\d{2}/)[0]?.trim() || convPreview;
      if (partner === '全选') continue;

      await clickGridcell(partner.substring(0, 6));

      // Load more if available
      await clickLoadMore();

      // Extract detail
      const detail = await extractDetail();

      // Parse messages from detail text
      const messages = parseMessages(detail);

      conversations.push({
        tab: tabName,
        partner: partner.substring(0, 60),
        messages,
      });
    }
  }

  return conversations;
}

// Parse chat detail text into structured messages
function parseMessages(text) {
  if (!text) return [{ time: '', type: '空', content: '(无消息内容)' }];

  const messages = [];
  // Pattern: optional date-time followed by content
  // Matches "2026-1-30 18:02 内容" or "昨天 10:12 内容" or "凌晨 00:23 内容"
  const lines = text.split('\n').filter(l => l.trim());
  let currentTime = '';
  let currentContent = [];

  for (const line of lines) {
    const trimmed = line.trim();
    // Check if line starts with a time pattern
    const timeMatch = trimmed.match(
      /^(\d{4}[-\/]\d{1,2}[-\/]\d{1,2}\s+\d{1,2}:\d{2}|\d{1,2}[-\/]\d{1,2}\s+\d{1,2}:\d{2}|昨天\s+\d{1,2}:\d{2}|今天\s+\d{1,2}:\d{2}|凌晨\s+\d{1,2}:\d{2}|星期[一二三四五六日天]\s+\d{1,2}:\d{2})/
    );

    if (timeMatch) {
      // Save previous message
      if (currentContent.length > 0) {
        messages.push({
          time: normalizeTime(currentTime),
          type: detectType(currentContent.join(' ')),
          content: currentContent.join(' ').substring(0, 500),
        });
      }
      currentTime = timeMatch[1];
      currentContent = [trimmed.substring(timeMatch[1].length).trim()];
    } else if (trimmed === '你收到一条新类型消息，请打开抖音app查看') {
      // Standalone new-type message
      messages.push({
        time: normalizeTime(currentTime),
        type: '新类型消息',
        content: trimmed,
      });
      currentContent = [];
    } else {
      currentContent.push(trimmed);
    }
  }

  // Don't forget the last message
  if (currentContent.length > 0) {
    messages.push({
      time: normalizeTime(currentTime),
      type: detectType(currentContent.join(' ')),
      content: currentContent.join(' ').substring(0, 500),
    });
  }

  return messages.length > 0 ? messages : [{ time: '', type: '空', content: '(无消息内容)' }];
}

function normalizeTime(t) {
  if (!t) return '';
  // Return as-is, the extract-and-save.js script handles parsing
  return t;
}

function detectType(content) {
  if (!content) return '文字';
  if (content.includes('[图片]') || content.includes('[Photo]')) return '图片';
  if (content.includes('[视频]') || content.includes('[Video]')) return '视频';
  if (content.includes('分享')) return '分享';
  if (content.includes('新类型消息')) return '新类型消息';
  return '文字';
}

// Run extraction
(async () => {
  try {
    const conversations = await extract(page);
    const account = await page.evaluate(() => {
      const t = document.body.textContent || '';
      const nick = (t.match(/(\S+)\s*抖音号/) || [])[1] || '';
      const id = (t.match(/抖音号[：:]\s*(\S+)/) || [])[1] || '';
      const follow = (t.match(/关注\s*(\d+)/) || [])[1] || '0';
      const fans = (t.match(/粉丝\s*(\d+)/) || [])[1] || '0';
      const likes = (t.match(/获赞\s*(\d+)/) || [])[1] || '0';
      return { nickname: nick, douyin_id: id, following: +follow, followers: +fans, likes: +likes };
    });

    console.log(JSON.stringify({ account, conversations }));
  } catch (e) {
    console.error('Extraction error:', e.message);
  }
})().catch(e => console.error(e));
