import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
if(existsSync('.env.local'))console.log('Existing .env.local preserved.');
else {const template=readFileSync('.env.example','utf8').replace('TELEGRAM_WEBHOOK_SECRET=','TELEGRAM_WEBHOOK_SECRET='+randomBytes(32).toString('hex')).replace('ERASURE_KEY=','ERASURE_KEY='+randomBytes(32).toString('hex'));writeFileSync('.env.local',template,{mode:0o600});console.log('Created .env.local with local secrets. Add your existing bot username and token there when ready.');}
