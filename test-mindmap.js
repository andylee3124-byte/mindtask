const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));

  await page.goto('http://localhost:3456', { waitUntil: 'networkidle' });
  await page.waitForTimeout(2000);
  
  console.log('=== 1. 创建脑图 ===');
  await page.locator('aside button').first().click();
  await page.waitForTimeout(1000);
  
  let nodeCount = await page.locator('.mindmap-canvas .rounded-2xl').count();
  console.log(`初始节点数: ${nodeCount}`);

  console.log('\n=== 2. 右键测试 ===');
  const rootNode = page.locator('.mindmap-canvas .rounded-2xl').first();
  await rootNode.click({ button: 'right' });
  await page.waitForTimeout(500);
  
  const menuBtn = page.locator('.fixed.z-\\[200\\] button').first();
  const menuText = await menuBtn.textContent().catch(() => 'none');
  console.log('菜单按钮:', menuText);
  
  await menuBtn.click();
  await page.waitForTimeout(1500); // Wait for setTimeout to fire
  
  const nodeCountAfter = await page.locator('.mindmap-canvas .rounded-2xl').count();
  console.log(`右键添加后节点数: ${nodeCountAfter}`);
  
  if (nodeCountAfter > nodeCount) {
    console.log('✅ 右键添加子节点成功!');
  } else {
    console.log('❌ 右键添加子节点失败');
  }

  console.log('\n=== 3. Tab键测试 ===');
  // Double click first node to enter edit mode
  const firstNode = page.locator('.mindmap-canvas .rounded-2xl').first();
  await firstNode.dblclick();
  await page.waitForTimeout(500);
  
  const input = page.locator('.mindmap-canvas input').first();
  const hasInput = await input.count() > 0;
  console.log('输入框存在:', hasInput);
  
  if (hasInput) {
    await input.fill('测试文字');
    await page.waitForTimeout(200);
    
    await input.press('Tab');
    await page.waitForTimeout(1500);
    
    const nodeCountTab = await page.locator('.mindmap-canvas .rounded-2xl').count();
    const inputCountTab = await page.locator('.mindmap-canvas input').count();
    console.log(`Tab后节点数: ${nodeCountTab}, 输入框: ${inputCountTab}`);
    
    if (nodeCountTab > nodeCountAfter) {
      console.log('✅ Tab添加子节点成功!');
    } else {
      console.log('❌ Tab添加子节点失败');
    }
  }

  console.log('\n=== 4. Enter键测试 ===');
  const input2 = page.locator('.mindmap-canvas input').first();
  if (await input2.count() > 0) {
    await input2.press('Enter');
    await page.waitForTimeout(1500);
    
    const nodeCountEnter = await page.locator('.mindmap-canvas .rounded-2xl').count();
    console.log(`Enter后节点数: ${nodeCountEnter}`);
  }

  console.log('\n=== 错误汇总 ===');
  if (errors.length === 0) {
    console.log('✅ 无JS错误');
  } else {
    errors.forEach(e => console.log('❌', e.substring(0, 200)));
  }

  await browser.close();
})().catch(e => {
  console.error('测试异常:', e.message);
  process.exit(1);
});
