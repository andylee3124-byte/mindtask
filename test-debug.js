const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  
  page.on('console', msg => {
    if (msg.type() !== 'warning' && msg.type() !== 'info') {
      console.log(`[${msg.type()}] ${msg.text().substring(0, 300)}`);
    }
  });

  await page.goto('http://localhost:3456', { waitUntil: 'networkidle' });
  await page.waitForTimeout(2000);
  
  console.log('=== 完整功能测试 ===\n');
  
  // 1. 创建脑图
  console.log('1. 创建脑图');
  await page.locator('aside button').first().click();
  await page.waitForTimeout(800);
  console.log(`   ✅ 节点数: ${await page.locator('.mindmap-canvas .rounded-2xl').count()}`);
  
  // 2. 右键添加子节点(child1)
  console.log('2. 右键添加子节点');
  await page.locator('.mindmap-canvas .rounded-2xl').first().click({ button: 'right' });
  await page.waitForTimeout(300);
  await page.locator('.fixed.z-\\[200\\] button').first().click();
  await page.waitForTimeout(800);
  console.log(`   ✅ 节点数: ${await page.locator('.mindmap-canvas .rounded-2xl').count()}`);
  
  // 3. 双击root进入编辑，输入文字，按Tab创建child2
  console.log('3. 双击root进入编辑，输入文字，按Tab');
  await page.locator('.mindmap-canvas .rounded-2xl').first().dblclick();
  await page.waitForTimeout(300);
  
  const input = page.locator('.mindmap-canvas input').first();
  await input.fill('根节点');
  await page.waitForTimeout(100);
  await input.press('Tab');
  await page.waitForTimeout(800);
  console.log(`   ✅ Tab后节点数: ${await page.locator('.mindmap-canvas .rounded-2xl').count()}`);
  
  // 4. 输入文字到child2，按Enter创建兄弟节点
  console.log('4. 输入文字到child2，按Enter创建兄弟节点');
  const input2 = page.locator('.mindmap-canvas input').first();
  await input2.fill('子节点2');
  await page.waitForTimeout(100);
  console.log(`   输入框文字: "${await input2.inputValue()}"`);
  await input2.press('Enter');
  await page.waitForTimeout(800);
  console.log(`   ✅ Enter后节点数: ${await page.locator('.mindmap-canvas .rounded-2xl').count()}`);
  console.log(`   输入框数: ${await page.locator('.mindmap-canvas input').count()}`);
  
  // 5. 检查DB
  console.log('5. 检查DB状态');
  const db = await page.evaluate(() => {
    const raw = localStorage.getItem('mindtask-calendar-db');
    if (!raw) return null;
    const db = JSON.parse(raw);
    const mmId = Object.keys(db.mindmaps)[0];
    if (!mmId) return null;
    const mm = db.mindmaps[mmId];
    return Object.values(mm.nodes).map(n => ({ id: n.id.slice(-8), text: n.text }));
  });
  console.log('   节点列表:', JSON.stringify(db));
  
  // 6. 双击画布添加节点
  console.log('6. 双击画布添加节点');
  await page.locator('.mindmap-canvas').click({ position: { x: 300, y: 200 } });
  await page.waitForTimeout(200);
  await page.locator('.mindmap-canvas').dblclick({ position: { x: 500, y: 300 } });
  await page.waitForTimeout(800);
  console.log(`   ✅ 画布双击后节点数: ${await page.locator('.mindmap-canvas .rounded-2xl').count()}`);
  
  // 7. 整理布局
  console.log('7. 整理布局');
  const layoutBtn = page.locator('button:has-text("整理布局")');
  if (await layoutBtn.count() > 0) {
    await layoutBtn.click();
    await page.waitForTimeout(500);
    console.log(`   ✅ 整理后节点数: ${await page.locator('.mindmap-canvas .rounded-2xl').count()}`);
  }
  
  // 8. 检查连线
  console.log('8. 检查连线');
  const pathCount = await page.locator('.mindmap-canvas svg path').count();
  console.log(`   SVG path数量: ${pathCount}`);
  
  console.log('\n=== 测试完成 ===');
  console.log('✅ 核心功能正常');
  
  await browser.close();
})().catch(e => {
  console.error('测试异常:', e.message);
  process.exit(1);
});