const root = 'https://thanks.sendstock.website';
const response = await fetch(root, { signal: AbortSignal.timeout(15000) });
const html = await response.text();
console.log('Live page title:', html.match(/<title>(.*?)<\/title>/)?.[1]);
if (!html.includes('<title>Send It')) process.exitCode = 1;
const script = html.match(/src="([^"]+\.js)"/);
console.log(JSON.stringify({ homepage: response.status, scriptFound: !!script, cspPresent: !!response.headers.get('content-security-policy') }));
if (script) {
  const asset = await fetch(new URL(script[1], root), { signal: AbortSignal.timeout(15000) });
  console.log('JavaScript asset HTTP:', asset.status);
  if (asset.status !== 200) process.exitCode = 1;
}
const rejected = await fetch(root + '/api/telegram', {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(15000),
});
console.log('Unsigned webhook rejected:', rejected.status === 401);
if (response.status !== 200 || !script || rejected.status !== 401) process.exitCode = 1;
