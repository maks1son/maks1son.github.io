import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(fileURLToPath(new URL('..', import.meta.url)));

/**
 * Настройки сервера. Все значения можно переопределить переменными окружения —
 * это упрощает перенос на сервер компании без правки кода.
 */
export function loadConfig(overrides = {}) {
  const dataDir = path.resolve(
    overrides.dataDir
      || process.env.ROSOCENKA_DATA_DIR
      || path.join(rootDir, 'data')
  );

  return {
    rootDir,
    distDir: path.join(rootDir, 'dist'),
    dataDir,
    dbPath: path.join(dataDir, 'rosocenka.db'),
    uploadsDir: path.join(dataDir, 'uploads'),
    port: overrides.port ?? Number(process.env.PORT || 8787),
    host: overrides.host ?? process.env.HOST ?? '127.0.0.1',
    // Авторизация появится на финальном этапе; пока API открыт только внутри компании.
    authEnabled: overrides.authEnabled ?? process.env.ROSOCENKA_AUTH === 'true',
    maxUploadBytes: 15 * 1024 * 1024,
  };
}
