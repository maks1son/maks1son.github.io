import { once } from 'node:events';
import { createPilotApp } from './pilot.js';
import { createPilotBackup, restorePilotBackup } from './pilot-backup.js';

const usage = `Корпоративный пилот РусОценки (только синтетические данные)
  node server/pilot-cli.js start
  node server/pilot-cli.js backup  <папка данных> <новая или пустая папка копии>
  node server/pilot-cli.js restore <папка копии>  <новая или пустая папка данных>

При запуске задайте RUSOCENKA_PILOT_DATA_DIR. Порт 8788 или RUSOCENKA_PILOT_PORT.
Первый запуск: RUSOCENKA_PILOT_ADMIN_LOGIN, RUSOCENKA_PILOT_ADMIN_NAME,
RUSOCENKA_PILOT_ADMIN_PASSWORD. Существующую учётную запись они не перезаписывают.
Хост всегда 127.0.0.1. Автономный сайт и старый демонстрационный API не подключаются.`;
async function start() {
  const value = process.env.RUSOCENKA_PILOT_PORT ?? '8788';
  const port = Number(value);
  if (!/^[0-9]{1,5}$/.test(value) || !Number.isInteger(port) || port < 0 || port > 65535) throw new Error('Проверьте порт пилота.');
  const bootstrapAdmin = process.env.RUSOCENKA_PILOT_ADMIN_PASSWORD === undefined ? undefined : {
    login: process.env.RUSOCENKA_PILOT_ADMIN_LOGIN ?? 'admin@example.test',
    name: process.env.RUSOCENKA_PILOT_ADMIN_NAME ?? 'Администратор пилота',
    password: process.env.RUSOCENKA_PILOT_ADMIN_PASSWORD,
  };
  const ctx = createPilotApp({
    dataDir: process.env.RUSOCENKA_PILOT_DATA_DIR,
    bootstrapAdmin,
    onError: ({ code, errno }) => console.error('Ошибка пилота:', code ?? errno ?? 'internal_error'),
  });
  const server = ctx.app.listen(port, '127.0.0.1');
  try {
    await once(server, 'listening');
  } catch (error) {
    ctx.close();
    throw error;
  }
  console.log('Локальный пилот (синтетические данные): http://127.0.0.1:' + server.address().port + '/');
  console.log('Папка данных пилота: ' + ctx.dataDir);
  let closing = false;
  const close = () => {
    if (closing) return;
    closing = true;
    server.close(() => ctx.close());
    server.closeIdleConnections();
  };
  process.once('SIGINT', close);
  process.once('SIGTERM', close);
}
const [command, left, right, ...extra] = process.argv.slice(2);
try {
  if (command === 'start' && !left && !right) await start();
  else if (command === 'backup' && left && right && !extra.length) {
    console.log(JSON.stringify(createPilotBackup({ dataDir: left, destination: right }), null, 2));
  } else if (command === 'restore' && left && right && !extra.length) {
    console.log(JSON.stringify(restorePilotBackup({ backupDir: left, destination: right }), null, 2));
  } else {
    console.log(usage);
    if (command && command !== '--help' && command !== '-h') process.exitCode = 2;
  }
} catch (error) {
  console.error('Пилот:', error.message);
  process.exitCode = 1;
}
