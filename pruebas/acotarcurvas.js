// v72: Auto acotar pone UNA cota de arco por curva, con el largo de la curva (no la cuerda) y la misma letra que una recta.
//   Números a mano: cuadrado de 10 con el lado 1 a curvatura 0.5 → radio 6.25, θ = 4·atan(0.5), largo 6.25·θ = 11.591190 m.
//   Arco de radio 10 de 0° a 90° → largo 15.707963 m.
//   node pruebas/acotarcurvas.js [index.html]      (W=390 para celular)
const { chromium } = require(process.env.PLAYWRIGHT || require('path').join(__dirname, 'pw.js'));
const path = require('path');
(async () => {
  const W = +(process.env.W || 1100), movil = W < 600;
  const archivo = path.resolve(process.argv[2] || path.join(__dirname, '..', 'index.html'));
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: W, height: movil ? 844 : 820 }, isMobile: movil, hasTouch: movil, acceptDownloads: true });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error') errs.push('console ' + m.text().slice(0, 160)); });
  let fallas = 0; const ok = (bien, txt) => { console.log((bien ? 'bien  ' : 'FALLA ') + txt); if (!bien) fallas++; };
  const casi = (a, b2, t) => Math.abs(a - b2) < (t || 1e-6);
  await p.goto('file://' + archivo); await p.waitForSelector('header.tv-header');
  await p.evaluate(v => { localStorage.clear(); localStorage.setItem('minicivil', JSON.stringify(v));
    localStorage.setItem('minicivil__t', String(Date.now() + 99999));
    localStorage.setItem('minicivil_dibAcotar', JSON.stringify({ lados: true, arco: true }));
    sessionStorage.setItem('minicivil_nav', JSON.stringify({ vista: 'proyecto', id: 1, tab: 'dibujo' })); },
    [{ id: 1, nombre: 'Z', creado: '', dibujos: [{ id: 2, nombre: 'd', sig: 9, objs: [
      { id: 1, t: 'pl', c: true, v: [{ x: 0, y: 0, b: 0.5 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }] },
      { id: 2, t: 'ar', c: { x: 30, y: 0 }, r: 10, a1: 0, a2: Math.PI / 2 },
      { id: 3, t: 'pl', c: true, v: [{ x: 0, y: 30 }, { x: 10, y: 30, b: -0.3 }, { x: 10, y: 40 }, { x: 0, y: 40 }] }] }] }]);
  await p.reload(); await p.waitForSelector('.tv-dib-svg'); await p.waitForTimeout(500);
  await p.click('.mc-rapida [data-accion=todo]'); await p.waitForTimeout(300);
  await p.click('.tv-dib-nav button[data-grupo=herramientas]'); await p.waitForTimeout(200);
  await p.click('.tv-dib-hoja button[data-herr="autoacotar"]'); await p.waitForTimeout(200);
  await p.click('.tv-dib-cmd button:has-text("Acotar todo")'); await p.waitForTimeout(400);
  const objs = await p.evaluate(() => { vaciarGuardado(); return JSON.parse(localStorage.getItem('minicivil'))[0].dibujos[0].objs; });
  const cotas = objs.filter(o => o.t === 'cota'), arcos = cotas.filter(o => o.bul), textos = objs.filter(o => o.t === 'tx');
  ok(cotas.length === 9, 'cada lado lleva una sola cota: 4 + 1 (arco) + 4 = 9 (' + cotas.length + ')');
  ok(arcos.length === 3, 'tres de ellas son cotas de curva (' + arcos.length + ')');
  ok(!textos.some(t => /^Arco /.test(t.s)), 'el arco ya no sale como texto suelto "Arco …"');
  const med = await p.evaluate(cs => cs.map(c => DIB.medidaCota(c)), arcos);
  const L1 = 6.25 * 4 * Math.atan(0.5);
  ok(med.some(m => casi(m, L1)), 'lado curvo del cuadrado: mide el largo de la curva ' + L1.toFixed(6) + ' (' + med.map(m => m.toFixed(6)).join(', ') + ')');
  ok(med.some(m => casi(m, Math.PI * 5)), 'arco de radio 10 y 90°: 15.707963');
  // el lado que se mete en la figura (curvatura -0.3 en una figura contra el reloj) lleva la cota hacia afuera de la figura
  const geo = await p.evaluate(cs => cs.map(c => { const K = DIB.cotaArco(c); return { fuera: K.fuera, m: K.en(0.5) }; }), arcos);
  ok(geo.some(g => g.fuera === -1 && g.m.x > 8.5 + 1e-9), 'el arco que se mete en la figura lleva su cota por fuera de la figura (hacia el centro del arco)');
  ok(geo.filter(g => g.fuera === 1).length === 2, 'los otros dos, por fuera del arco');
  // en pantalla: una sola medida por curva, letra 12 como las rectas, con el arco de verdad
  const svg = await p.evaluate(() => { const s = document.querySelector('.tv-dib-svg'); const t = [...s.querySelectorAll('text')].map(x => ({ s: x.textContent, f: x.getAttribute('font-size') }));
    return { t, arcos: [...s.querySelectorAll('path')].filter(x => /A[\d.]+,[\d.]+ 0 [01] [01]/.test(x.getAttribute('d') || '')).length }; });
  const tL1 = svg.t.filter(x => x.s === L1.toFixed(3)), tArc = svg.t.filter(x => x.s === '15.708'), t10 = svg.t.filter(x => x.s === '10.000');
  ok(tL1.length === 1 && tArc.length === 1, 'en pantalla cada curva tiene una sola medida (' + tL1.length + ', ' + tArc.length + ')');
  ok(tL1.concat(tArc).every(x => x.f === (t10[0] || {}).f), 'misma letra que la cota de una recta (' + (t10[0] || {}).f + ')');
  ok(svg.arcos >= 3, 'las líneas de las cotas de curva son arcos de verdad (' + svg.arcos + ')');
  // DXF: la cota de curva sale como polilínea con curvatura y su texto
  const dxf = await p.evaluate(o => crearDXF({ objs: o }), objs);
  ok(new RegExp('\\n' + L1.toFixed(3) + '\\r?\\n').test(dxf) && /\n15\.708\r?\n/.test(dxf), 'el DXF lleva las medidas de las curvas');
  ok((dxf.match(/\n\s*42\r?\n/g) || []).length >= 2 + 3, 'el DXF lleva los arcos de las cotas con su curvatura (grupo 42)');
  // mover sin perder la curva
  const mov = await p.evaluate(c => { const q = transformar(c, v => ({ x: v.x + 5, y: v.y + 7 })); return [DIB.medidaCota(c), DIB.medidaCota(q)]; }, arcos[0]);
  ok(casi(mov[0], mov[1]), 'al mover la cota de curva conserva su largo');
  // tocar la cota de curva la elige
  await p.click('.tv-dib-nav button[data-grupo=editar]'); await p.waitForTimeout(200);
  await p.click('.tv-dib-hoja button[data-herr="elegir"]'); await p.waitForTimeout(200);
  const pt = await p.evaluate(c => { const K = DIB.cotaArco(c), q = K.en(0.8), rc = document.querySelector('.tv-dib-svg').getBoundingClientRect(), s = MC_DIB.aP(q); return { x: rc.left + s.X, y: rc.top + s.Y }; }, arcos.find(c => c.a.x > 20));
  if (movil) await p.touchscreen.tap(pt.x, pt.y); else await p.mouse.click(pt.x, pt.y); await p.waitForTimeout(400);
  const panel = await p.evaluate(() => document.body.innerText.includes('Largo de la curva')); if (!panel) console.log('toque en', JSON.stringify(pt), (await p.evaluate(() => document.querySelector('.tv-dib-panel') ? document.querySelector('.tv-dib-panel').innerText.slice(0, 200) : 'sin panel')));
  ok(panel, 'al tocar la cota de curva el panel dice "Largo de la curva"');
  ok(!errs.length, 'sin errores (' + errs.join(' | ').slice(0, 200) + ')');
  console.log(fallas ? 'FALLAS: ' + fallas : 'TODO BIEN'); await b.close(); process.exit(fallas ? 1 : 0);
})();
