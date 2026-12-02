import {test,expect} from '@playwright/test';
test.beforeEach(async({page})=>{
  await page.route('**/api/health',route=>route.fulfill({json:{ok:true,botConfigured:false,botName:null,liveEvidence:false}}));
});
test('public workspace is wallet-free and honest about the network',async({page})=>{
  await page.goto('/');await expect(page.getByRole('heading',{name:'A little thanks. A verifiable payment.'})).toBeVisible();
  await page.screenshot({path:'test-results/home-desktop.png',fullPage:true});
  await expect(page.getByText('Diana testnet',{exact:true}).first()).toBeVisible();
  await page.getByRole('link',{name:'Verify a payment',exact:true}).first().click();
  await expect(page.getByLabel('Transaction hash')).toBeVisible();await expect(page.getByText('No wallet needed.')).toBeVisible();
  await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.screenshot({path:'test-results/proof-mobile.png',fullPage:true});
});
test('link proof waits for Telegram comparison-code confirmation',async({page})=>{
  await page.addInitScript(()=>{(window as any).qorex={native:{enable:async()=>{},getKey:async()=>({bech32Address:'qor1testwallet'}),signArbitrary:async()=>({signatureType:'ml-dsa-87-hybrid'}),signAndBroadcast:async()=>({})}};});
  await page.route('**/api/link/challenge',r=>r.fulfill({json:{message:'link challenge',operation:'link'}}));
  await page.route('**/api/link/proof',r=>r.fulfill({json:{id:'candidate',comparisonCode:'ABC123'}}));
  await page.goto('/link#testcapability');await page.getByRole('button',{name:'Connect QoreX'}).click();await page.getByRole('button',{name:'Sign linking proof'}).click();
  await expect(page.getByText('ABC123',{exact:true})).toBeVisible();await expect(page.getByRole('heading',{name:'Confirm in Telegram'})).toBeVisible();
  expect(new URL(page.url()).hash).toBe('');
});
test('ambiguous wallet failure never offers another payment',async({page})=>{
  const intent={id:'test',chainId:'qorechain-diana',sender:'qor1sender',recipient:'qor1recipient',amountUqor:'1000000',memo:'qthanks:v1:test',state:'CREATED',expiresAt:new Date(Date.now()+600000).toISOString()};let state='CREATED';
  await page.addInitScript(()=>{(window as any).qorex={native:{enable:async()=>{},getKey:async()=>({bech32Address:'qor1sender'}),signArbitrary:async()=>({}),signAndBroadcast:async()=>{throw new Error('Connection lost');}}};});
  await page.route('**/api/tips/test/challenge',r=>r.fulfill({json:{nonce:'nonce',message:'checkout',sender:'qor1sender'}}));
  await page.route('**/api/tips/test/authorize',r=>r.fulfill({json:{token:'session',intent}}));
  await page.route('**/api/tips/test/reserve',r=>{state='SIGNING';return r.fulfill({json:{...intent,state}});});
  await page.route('**/api/tips/test/unknown',r=>{state='UNKNOWN';return r.fulfill({json:{ok:true}});});
  await page.route('**/api/tips/test',r=>r.fulfill({json:{...intent,state}}));
  await page.goto('/tip/test');await page.getByRole('button',{name:'Unlock with QoreX'}).click();await page.getByRole('button',{name:'Approve 1 test QOR'}).click();
  await expect(page.getByRole('heading',{name:'Check your wallet history'})).toBeVisible();await expect(page.getByRole('button',{name:'Approve 1 test QOR'})).toHaveCount(0);
  await expect(page.getByLabel('Transaction hash from QoreX')).toBeVisible();
});
