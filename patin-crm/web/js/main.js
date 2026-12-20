'use strict';
/* Патинъ CRM — запуск приложения и автоблокировка */

const APP_VERSION = '1.0.0';

(async function boot() {
  try {
    await IDB.open();
    await Store.load();
    await KV.load();
    Theme.start();
    /* просим систему не вычищать базу при нехватке места */
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    App.render();
  } catch (e) {
    console.error(e);
    document.getElementById('app').innerHTML = '<div class="auth"><div class="auth-body"><h2 class="h2">Не удалось открыть базу данных</h2><p>' + esc(e && e.message ? e.message : e) + '</p><p class="muted small">Закройте приложение и откройте снова. Если ошибка повторяется, освободите место на устройстве.</p></div></div>';
  }
})();

['touchstart', 'input', 'scroll'].forEach(ev => document.addEventListener(ev, () => { App.lastActive = Date.now(); }, { passive: true, capture: true }));

/* автоблокировка: после простоя нужно войти заново (PIN-код или пароль); черновики сделок сохраняются */
function lockCheck() {
  if (!App.me) return;
  const min = Cfg.get().lockMinutes;
  if (min > 0 && Date.now() - App.lastActive > min * 60000) { Auth.logout(); toast('Экран заблокирован после простоя'); }
}
setInterval(lockCheck, 15000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { lockCheck(); Theme.apply(); } });
