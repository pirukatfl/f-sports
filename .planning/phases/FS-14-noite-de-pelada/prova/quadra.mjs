// Prova do modo quadra no navegador (fase 14). Precisa de um ambiente local: o app (BASE) apontando para um Postgres com
// PostgREST e um login de mentira; nada daqui roda no banco hospedado. TOKEN = JWT do dono; TEAM = id do time, que tem
// um jogo em andamento com confirmados. `PLAYWRIGHT` = pasta do pacote, se não estiver no projeto.
//   BASE=http://127.0.0.1:3300 TEAM=<uuid> TOKEN=<jwt> node .planning/phases/FS-14-noite-de-pelada/prova/quadra.mjs
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright');
const { BASE, TEAM, TOKEN, SHOTS } = process.env;
const sub = JSON.parse(Buffer.from(TOKEN.split('.')[1], 'base64url')).sub;
const session = {
  access_token: TOKEN, refresh_token: 'r', token_type: 'bearer', expires_in: 864000,
  expires_at: Math.floor(Date.now() / 1000) + 864000,
  user: { id: sub, aud: 'authenticated', email: 'x@x.test', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01' },
};
let failed = 0;
const eq = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  console.log(`${ok ? 'ok' : 'FALHOU'} ${name}${ok ? '' : `: veio ${JSON.stringify(got)}, esperado ${JSON.stringify(want)}`}`);
};

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
await context.addCookies([{ name: 'sb-127-auth-token', value: 'base64-' + Buffer.from(JSON.stringify(session)).toString('base64url'), domain: new URL(BASE).hostname, path: '/' }]);
const errors = [];
const open = async (path) => {
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
  await page.goto(BASE + path, { waitUntil: 'networkidle', timeout: 90000 });
  return page;
};
const shot = async (page, name, full) => SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: full });
const scores = (page) => page.locator('.quadra-score').allTextContents();

// ── montar a noite ──
let page = await open(`/times/${TEAM}`);
const night = page.getByRole('region', { name: 'Times da noite' });
await night.getByRole('combobox', { name: 'Quantos times' }).selectOption('3');
await night.getByRole('button', { name: 'Sortear times' }).click();
await shot(page, 'noite-previa', true);
await night.getByRole('button', { name: 'Começar a noite' }).click();
await night.getByRole('link', { name: 'Abrir modo quadra' }).waitFor();
await shot(page, 'noite-montada', true);
eq('3 times montados', await night.getByRole('list').first().getByRole('listitem').count(), 3);
await night.getByRole('link', { name: 'Abrir modo quadra' }).click();

// ── partida ──
await page.getByRole('button', { name: 'Começar', exact: true }).click();
await page.locator('.quadra-score').first().waitFor();
await page.waitForLoadState('networkidle');
await shot(page, 'quadra-inicio');
const goalA = page.locator('.quadra-half .quadra-goal').nth(0);
const goalB = page.locator('.quadra-half .quadra-goal').nth(1);
eq('botão de gol com 2 cm ou mais', (await goalA.boundingBox()).height >= 76, true);

// três gols sem rede: aparecem na hora, ficam no aparelho e chegam quando a rede volta
await context.setOffline(true);
await goalA.click();
await goalB.click();
await goalB.click();
eq('gols na hora, sem rede', await scores(page), ['1', '2']);
await page.getByText('3 toques para enviar').waitFor();
eq('fim por gols avisa', await page.getByText('Fechou em gols!').count(), 1);
await shot(page, 'quadra-offline');
await page.close();
await context.setOffline(false);
page = await open(`/times/${TEAM}/quadra`);
await page.getByText(/toques? para enviar/).waitFor({ state: 'detached', timeout: 30000 });
await page.reload({ waitUntil: 'networkidle' });
eq('três gols no banco depois de fechar a aba', await scores(page), ['1', '2']);

await page.getByRole('button', { name: 'Desfazer gol' }).click();
await page.waitForLoadState('networkidle');
await page.reload({ waitUntil: 'networkidle' });
eq('desfazer chega no banco', await scores(page), ['1', '1']);

// relógio: 2 minutos com a tela escondida contam
const seconds = async () => { const [m, s] = (await page.locator('.quadra-clock').textContent()).split(':'); return Number(m) * 60 + parseInt(s, 10); };
const before = await seconds();
await page.clock.install({ time: Date.now() });
await page.reload({ waitUntil: 'networkidle' });
await page.clock.fastForward('02:00');
await page.waitForTimeout(100);
eq('o tempo segue pela hora de início', (await seconds()) - before >= 115, true);
await page.close();
page = await open(`/times/${TEAM}/quadra`);
await page.getByRole('button', { name: 'Encerrar partida' }).first().click();
await page.getByText('Próxima partida').waitFor();
await page.waitForLoadState('networkidle');
await shot(page, 'quadra-proxima');
await page.goto(`${BASE}/times/${TEAM}`, { waitUntil: 'networkidle' });
eq('resumo na página do time', await page.getByRole('button', { name: 'Compartilhar resumo da noite' }).count(), 1);
eq('sem placar único com partidas', await page.getByRole('button', { name: 'Salvar placar' }).count(), 0);
await shot(page, 'noite-com-partida', true);

eq('sem erros de página', errors, []);
await browser.close();
process.exit(failed ? 1 : 0);
