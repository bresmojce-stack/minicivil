// v71: la vista previa de un plano guardado se mueve y se acerca mientras se arman los objetos, y el Dibujo abre donde quedó.
// Sin moverla, el Dibujo abre con "Ver todo" como antes.
//   node pruebas/v71.js [carpeta del repositorio]
const { chromium } = require(process.env.PLAYWRIGHT || require('path').join(__dirname, 'pw.js'));
const path = require('path'), http = require('http'), fs = require('fs');
(async () => {
  const raiz = path.resolve(process.argv[2] || path.join(__dirname, '..'));
  const tipos = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.wasm': 'application/wasm' };
  const srv = http.createServer((q, r) => { let f = decodeURIComponent(q.url.split('?')[0]).replace(/^\/minicivil\//, '/'); if (f === '/') f = '/index.html';
    const ruta = path.join(raiz, f); if (!ruta.startsWith(raiz) || !fs.existsSync(ruta) || fs.statSync(ruta).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'Content-Type': tipos[path.extname(ruta)] || 'application/octet-stream' }); fs.createReadStream(ruta).pipe(r); });
  await new Promise(ok => srv.listen(0, ok)); const url = 'http://localhost:' + srv.address().port + '/minicivil/';
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); const ctx = await b.newContext({ viewport: { width: 1000, height: 760 } });
  await ctx.addInitScript(() => { window.MC_ESPERA_PREVIA = new Promise(z => { window.SOLTAR = z; }); });
  const errs = []; let fallas = 0; const ok = (bien, t) => { console.log((bien ? 'bien  ' : 'FALLA ') + t); if (!bien) fallas++; };
  let p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto(url); await p.waitForSelector('header.tv-header');
  // un plano de 22 000 objetos de todas las clases que van a la tarjeta
  await p.evaluate(async () => {
    const objs = [], col = ['#DC2626', '#16A34A', '#0284C7', undefined]; let id = 1;
    for (let i = 0; i < 22000; i++) { const x = 1000000 + (i % 200) * 7, y = 900000 + Math.floor(i / 200) * 7, c = col[i % 4], k = i % 11;
      if (k === 0) objs.push({ id: id++, t: 'pl', c: true, col: c, v: [{ x, y }, { x: x + 4, y }, { x: x + 4, y: y + 3, b: 0.4 }, { x, y: y + 3 }] });
      else if (k === 1) objs.push({ id: id++, t: 'ci', c: { x: x + 2, y: y + 2 }, r: 1.5, col: c });
      else if (k === 2) objs.push({ id: id++, t: 'p', x, y, z: 1500 + i / 1000, nom: String(i), d: 'TN' });
      else if (k === 3) objs.push({ id: id++, t: 'tx', p: { x, y }, s: 'T' + (i % 97), h: 1.2, col: c });
      else if (k === 4) objs.push({ id: id++, t: 'pl', tipo: 'disc', col: c, v: [{ x, y }, { x: x + 2, y: y + 1 }, { x: x + 5, y }, { x: x + 6, y: y + 4 }, { x: x + 1, y: y + 5 }] });
      else objs.push({ id: id++, t: 'l', a: { x, y }, b: { x: x + 5, y: y + 4 }, col: c });
    }
    await guardarProyectosIdb(TV_KEY, [{ id: 81, nombre: 'Grande', creado: 1, dibujos: [{ id: 82, nombre: 'Plano', sig: 1, objs }] }]);
    await TVDB.set(TV_KEY + '__t', Date.now() + 1e6); try { localStorage.removeItem(TV_KEY); } catch (_) {}
  });
  const abrir = async () => { await p.close(); p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
    await p.goto(url); await p.waitForSelector('.mc-proyecto'); await p.evaluate(() => document.querySelector('.mc-proyecto').click()); };
  const listo = () => p.waitForFunction(() => window.MC_DIB && MC_DIB.gl && MC_DIB.gl.listo, null, { timeout: 120000, polling: 100 });
  // 1.ª vez: prepara y guarda lo de la vista previa
  await abrir(); await p.evaluate(() => SOLTAR()); await listo(); await p.waitForTimeout(2500);
  // 2.ª vez: la vista previa sale; se mueve y se acerca
  await abrir();
  await p.waitForFunction(() => { const c = document.querySelector('.mc-previa'); return c && c.style.opacity === '1'; }, null, { timeout: 60000 });
  ok(await p.evaluate(() => /moverlo y acercarlo/.test(document.querySelector('.mc-armando').textContent)), 'el aviso dice que ya se puede mover y acercar');
  const foto = () => p.evaluate(() => document.querySelector('.mc-previa').toDataURL());
  const f0 = await foto(), bx = await p.locator('.mc-previa').boundingBox();
  const cx = bx.x + bx.width / 2, cy = bx.y + bx.height / 2;
  await p.mouse.move(cx, cy); await p.mouse.down(); await p.mouse.move(cx + 60, cy + 30, { steps: 6 }); await p.mouse.move(cx + 120, cy + 40, { steps: 6 }); await p.mouse.up();
  await p.waitForTimeout(200); const v1 = await p.evaluate(() => VISTA_PREVIA), f1 = await foto();
  ok(v1 && v1.id === 82 && f1 !== f0, 'arrastrar mueve la vista previa (' + (v1 && v1.cx.toFixed(1)) + ')');
  await p.mouse.move(cx, cy); await p.mouse.wheel(0, -400); await p.waitForTimeout(200);
  const v2 = await p.evaluate(() => VISTA_PREVIA);
  ok(v2 && v2.k > v1.k * 1.5, 'la rueda acerca (escala ' + v1.k.toFixed(3) + ' → ' + (v2 && v2.k.toFixed(3)) + ')');
  // el dedo: dos toques que se separan acercan
  await p.evaluate(() => { const c = document.querySelector('.mc-previa'), r = c.getBoundingClientRect(), X = r.left + r.width / 2, Y = r.top + r.height / 2;
    const ev = (t, id, x) => c.dispatchEvent(new PointerEvent(t, { pointerId: id, clientX: x, clientY: Y, bubbles: true, pointerType: 'touch' }));
    ev('pointerdown', 1, X - 20); ev('pointerdown', 2, X + 20); ev('pointermove', 1, X - 40); ev('pointermove', 2, X + 40); ev('pointerup', 1, X - 40); ev('pointerup', 2, X + 40); });
  await p.waitForTimeout(200); const v3 = await p.evaluate(() => VISTA_PREVIA);
  ok(v3 && Math.abs(v3.k / v2.k - 2) < 0.05, 'pellizcar con dos dedos acerca (×' + (v3 && (v3.k / v2.k).toFixed(2)) + ')');
  // al terminar de armar, el Dibujo abre donde quedó: el centro de la vista previa al centro del lienzo y con la misma escala
  await p.evaluate(() => SOLTAR()); await listo();
  const d = await p.evaluate(v => { const a = MC_DIB.aP({ x: v.cx, y: v.cy }), b = MC_DIB.aP({ x: v.cx + 10, y: v.cy }), r = document.querySelector('.tv-dib-fondo').getBoundingClientRect();
    return { dx: a.X - r.width / 2, dy: a.Y - r.height / 2, k: (b.X - a.X) / 10 }; }, v3);
  ok(Math.abs(d.dx) < 2 && Math.abs(d.dy) < 2 && Math.abs(d.k / v3.k - 1) < 1e-6, 'el Dibujo abre donde quedó la vista previa (' + d.dx.toFixed(1) + ', ' + d.dy.toFixed(1) + ' px; escala ' + d.k.toFixed(3) + ')');
  // sin moverla: "Ver todo" como antes
  await abrir(); await p.waitForFunction(() => { const c = document.querySelector('.mc-previa'); return c && c.style.opacity === '1'; }, null, { timeout: 60000 });
  await p.evaluate(() => SOLTAR()); await listo(); await p.waitForTimeout(300);
  const d2 = await p.evaluate(v => { const b = MC_DIB.aP({ x: v.cx + 10, y: v.cy }), a = MC_DIB.aP({ x: v.cx, y: v.cy }); return (b.X - a.X) / 10; }, v3);
  ok(Math.abs(d2 / v3.k - 1) > 0.1, 'sin mover la vista previa el Dibujo abre con "Ver todo" (escala ' + d2.toFixed(3) + ')');
  ok(!errs.length, 'sin errores en la página' + (errs.length ? ': ' + errs[0] : ''));
  await b.close(); srv.close();
  console.log(fallas ? fallas + ' FALLA(S)' : 'Todo bien'); process.exit(fallas ? 1 : 0);
})();
