import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {PrismaClient} from '@prisma/client';

const db = new PrismaClient();
const email = randomUUID()+'@example.test';
const password = 'test-password-for-sprint-one';
const browser = await chromium.launch({executablePath:process.env.CHROME_BIN || undefined});
try {
  const page = await browser.newPage({viewport:{width:390,height:844}});
  await page.goto(process.env.WEB_ORIGIN+'/en');
  await page.getByRole('button',{name:'Create account',exact:true}).click();
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password',{exact:true}).fill(password);
  await page.locator('#access form button').click();
  await page.getByText('Account created. Sign in to continue.').waitFor();
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password',{exact:true}).fill(password);
  await page.locator('#access form button').click();
  await page.getByLabel('Wedding name').fill('គម្រោងសាកល្បង');
  await page.getByRole('button',{name:'Create wedding'}).click();
  await page.getByRole('listitem').getByText('គម្រោងសាកល្បង').waitFor();
  await page.getByRole('link',{name:'ខ្មែរ'}).click();
  await page.getByRole('listitem').getByText('គម្រោងសាកល្បង').waitFor();
  assert.equal(await page.locator('html').getAttribute('lang'),'km');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.getByRole('button',{name:'ចាកចេញ'}).click();
  await page.getByRole('textbox',{name:'អាសយដ្ឋានអ៊ីមែល'}).waitFor();
  assert.equal(await page.request.get(process.env.WEB_ORIGIN+'/api/auth/me').then(r=>r.status()),401);
  console.log('Passed mobile registration, login, wedding creation, Khmer switch and logout.');
} finally {
  await browser.close();
  await db.wedding.deleteMany({where:{owner:{email}}});
  await db.audit_logs.deleteMany({where:{users:{email:email}}});
  await db.user.deleteMany({where:{email}});
  await db.$disconnect();
}
