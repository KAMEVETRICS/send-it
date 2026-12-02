import {defineConfig} from '@playwright/test';
const url=process.env.E2E_URL??'http://127.0.0.1:5176';
export default defineConfig({testDir:'./e2e',timeout:10000,fullyParallel:false,workers:1,use:{baseURL:url,channel:'chrome',screenshot:'only-on-failure'},webServer:{command:'npm run dev:web -- --host 127.0.0.1 --port 5176',url,reuseExistingServer:true},reporter:'list'});
