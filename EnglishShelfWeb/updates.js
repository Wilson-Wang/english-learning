const BUILD = '__BUILD__';
const sw = location.protocol !== 'file:' && window.isSecureContext && navigator.serviceWorker;
let pendingBuild, registration, checking = false;

function applyPendingUpdate() {
  if (!pendingBuild || checking || document.hidden || importing ||
      !['home','prefs'].includes(view) || document.querySelector('dialog[open], #import-status:not([hidden])')) return;
  location.reload();
}

function showAbout() {
  const dialog = document.createElement('dialog');
  dialog.className = 'practice';
  dialog.innerHTML = `<header><strong>关于英语书架</strong><button>关闭</button></header>
    <h2>英语书架 · v__VERSION__</h2><p>构建版本 ${BUILD}</p>
    <p>原文点读 · 生词与间隔复习 · 学习备份</p>
    <output aria-live="polite"></output>
    <div><button class="accent" data-check>检查更新</button><button data-force>强制更新</button></div>
    <p>强制更新会重新下载并打开应用，保留本机教材、进度、收藏和录音。</p>`;
  document.body.append(dialog);
  const status = dialog.querySelector('output');
  const actions = dialog.querySelectorAll('[data-check],[data-force]');
  dialog.querySelector('header button').onclick = () => dialog.close();
  dialog.onclose = () => dialog.remove();
  if (!sw) {
    status.textContent = '请通过 HTTPS 打开网页版以使用更新功能';
    actions.forEach(b => b.disabled = true);
  } else {
    status.textContent = pendingBuild ? '新版本已就绪，关闭弹窗后更新' : navigator.onLine ? '可联网检查更新' : '当前离线，联网后可重试';
    actions.forEach(b => b.onclick = async () => {
      const force = b.hasAttribute('data-force');
      checking = true;
      actions.forEach(button => button.disabled = true);
      status.textContent = force ? '正在重新下载…' : '正在检查更新…';
      try {
        const reg = await registerApp();
        await reg.update();
        const worker = reg.installing || reg.waiting || reg.active;
        if (!worker) throw Error();
        if (worker.state !== 'activated') await new Promise((resolve,reject) => {
          const timer = setTimeout(reject,30000);
          worker.onstatechange = () => {
            if (worker.state === 'activated' || worker.state === 'redundant') {
              clearTimeout(timer);
              if (worker.state === 'activated') resolve(); else reject();
            }
          };
        });
        const url = new URL('./英语书架.html', location.href);
        const response = await fetch(url.href+'?check='+Date.now(), {cache:'no-store'});
        if (!response.ok) throw Error();
        const latest = (await response.clone().text()).match(/const BUILD = '([a-f0-9]{12})';/)?.[1];
        if (!latest) throw Error();
        const name = 'english-shelf-app-' + latest;
        if (!await caches.has(name) || !await caches.match(url.href,{cacheName:name})) throw Error();
        if (force) await (await caches.open(name)).put(url.href,response);
        if (latest !== BUILD || force) {
          pendingBuild = latest;
          dialog.close();
        } else status.textContent = '已是最新版本';
      } catch {
        status.textContent = '更新未完成，请联网后重试。当前版本可继续使用。';
      } finally {
        checking = false;
        actions.forEach(button => button.disabled = false);
        applyPendingUpdate();
      }
    });
  }
  dialog.showModal();
}

async function registerApp() {
  registration ||= await sw.register('./sw.js',{updateViaCache:'none'});
  return registration;
}
if (sw) {
  const askVersion = () => sw.controller?.postMessage('version');
  sw.addEventListener('controllerchange', askVersion);
  sw.addEventListener('message', event => {
    if (event.source !== sw.controller || !event.data?.shelfBuild) return;
    pendingBuild = event.data.shelfBuild !== BUILD ? event.data.shelfBuild : null;
    applyPendingUpdate();
  });
  document.addEventListener('close',applyPendingUpdate,true);
  document.addEventListener('visibilitychange',() => {
    if (document.hidden) return;
    applyPendingUpdate();
    if (registration && navigator.onLine && !checking) registration.update().catch(() => notify('暂时无法检查更新'));
  });
  registerApp().then(askVersion).catch(() => notify('离线准备失败，请联网后到「关于」重试'));
}
