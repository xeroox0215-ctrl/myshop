/* ============================================================
   Flare Faceit — Patch JS (этапы 0-4)
   Весь код в try/catch, не ломает существующий код.
   Не трогает существующие функции, классы, id и данные.
   ============================================================ */

(function() {
  try {

  // ===== Глобальный namespace для патчей =====
  window.__patch = window.__patch || {};

  // ===== Вспомогательные =====

  var patchDebug = false;
  try {
    patchDebug = (/[?&]debug=1/).test(window.location.search || '');
  } catch(e) {}

  function patchDebugLog(msg) {
    if (!patchDebug) return;
    var box = document.getElementById('patch-debug-box');
    if (!box) {
      box = document.createElement('div');
      box.id = 'patch-debug-box';
      box.style.cssText = 'position:fixed;top:10px;left:10px;right:10px;z-index:9999;background:rgba(10,9,12,.95);border:1px solid var(--amber);border-radius:12px;padding:8px 10px;font-family:monospace;font-size:12px;color:#fff;box-shadow:0 4px 16px rgba(0,0,0,.5);display:none';
      document.body.insertBefore(box, document.body.firstChild);
    }
    var line = document.createElement('div');
    line.style.cssText = 'margin:2px 0;white-space:pre-wrap;word-break:break-word';
    line.textContent = msg;
    box.appendChild(line);
    box.style.display = 'block';
  }

  // Рендер структурированного состояния для debug-плашки
  function patchDebugRender() {
    if (!patchDebug) return;
    var box = document.getElementById('patch-debug-box');
    if (!box) return;
    // Удалим старую сводку если есть
    var old = box.querySelector('.patch-debug-summary');
    if (old) old.remove();
    var lines = [];
    lines.push('=== ПЛАТЧИ ПРОФИЛЯ (debug) ===');
    lines.push('Время на Flare: ' + (patchInfo.timeFlare.found ? 'найдено' : 'не найдено') +
      ', часы=' + patchInfo.timeFlare.hours + ', скрыто_элементов=' + patchInfo.timeFlare.removed);
    lines.push('Пиковый ELO: ' + (patchInfo.peakElo.found ? 'найдено' : 'не найдено') +
      ', статус=' + patchInfo.peakElo.status + ', матчей=' + patchInfo.peakElo.matches +
      (patchInfo.peakElo.error ? ', ошибка=' + patchInfo.peakElo.error : ''));
    lines.push('Пиковый K/D: ' + (patchInfo.peakKd.found ? 'найдено' : 'не найдено') +
      ', K/D=' + patchInfo.peakKd.kd);
    lines.push('История матчей: ' + (patchInfo.history.loaded ? 'загружена' : 'не загружена') +
      ', предметов=' + patchInfo.history.items +
      (patchInfo.history.error ? ', ошибка=' + patchInfo.history.error : ''));
    var summary = document.createElement('div');
    summary.className = 'patch-debug-summary';
    summary.style.cssText = 'margin:4px 0;padding:6px 8px;background:rgba(255,170,42,.15);border:1px solid var(--amber);border-radius:8px;font-size:11px;line-height:1.4';
    summary.textContent = lines.join('\n');
    box.insertBefore(summary, box.firstChild);
    box.style.display = 'block';
  }

  // Найти панель (sheet) по заголовку внутри #screen-profile
  function patchFindSheetByTitle(title) {
    try {
      var root = document.getElementById('screen-profile');
      if (!root) return null;
      var sheets = root.querySelectorAll('.glass');
      for (var i = 0; i < sheets.length; i++) {
        var children = sheets[i].children;
        if (children.length > 0 && children[0].textContent.trim() === title) {
          return sheets[i];
        }
      }
      return null;
    } catch(e) {
      patchDebugLog('patchFindSheetByTitle: ' + (e && e.message ? e.message : String(e)));
      return null;
    }
  }

  // Скрыть старый текст "Вы на пике — шкала удерживается..." в панели Пиковый ELO
  function patchHideOldPeakEloText(sheet) {
    if (!sheet) return;
    var divs = sheet.querySelectorAll('div');
    for (var i = 0; i < divs.length; i++) {
      var txt = (divs[i].textContent || '').trim();
      if (txt.indexOf('шкала удерживается') >= 0 || txt.indexOf('до пика ') === 0) {
        divs[i].dataset.patchHidden = 'true';
      }
    }
  }

  // Состояние для debug-плашки
  var patchInfo = {
    timeFlare: { found: false, hours: 0, removed: 0 },
    peakElo: { found: false, matches: 0, error: null, status: null },
    peakKd: { found: false, kd: 0 },
    history: { loaded: false, items: 0, error: null }
  };

  // ===== Этап 4: «Пиковый ELO» — добавить график к существующей панели =====
  (function() {
    try {
      var svgNS = 'http://www.w3.org/2000/svg';

      function patchRenderPeakEloGraph(sheet, items, error) {
        if (!sheet) return;
        var existing = sheet.querySelector('#patch-peak-elo-graph');
        if (existing) existing.remove();

        var wrap = document.createElement('div');
        wrap.id = 'patch-peak-elo-graph';
        wrap.style.cssText = 'margin-top:10px;display:flex;flex-direction:column;gap:8px';

        // Скрываем старый текст про шкалу только если график реально нарисован
        if (!error && items && items.length >= 2) {
          patchHideOldPeakEloText(sheet);
        }

        if (error) {
          var errWrap = document.createElement('div');
          errWrap.style.cssText = 'text-align:center;color:var(--red);font-size:12px;padding:16px 0;display:flex;flex-direction:column;align-items:center;gap:8px';
          var msg = document.createElement('div');
          msg.textContent = 'Не удалось загрузить историю';
          errWrap.appendChild(msg);
          var retryBtn = document.createElement('button');
          retryBtn.className = 'btn';
          retryBtn.style.cssText = 'padding:8px 16px;font-size:12px';
          retryBtn.textContent = 'Повторить';
          retryBtn.addEventListener('click', function() {
            wrap.remove();
            sheet.dataset.patchPeakElo = '';
            window.__patch.patchPeakElo && window.__patch.patchPeakElo();
          });
          errWrap.appendChild(retryBtn);
          wrap.appendChild(errWrap);
          sheet.appendChild(wrap);
          return;
        }

        if (!items || items.length < 2) {
          var loading = document.createElement('div');
          loading.style.cssText = 'text-align:center;color:var(--muted);font-size:12px;padding:16px 0';
          loading.textContent = 'Загружаем историю…';
          wrap.appendChild(loading);
          sheet.appendChild(wrap);
          return;
        }

        // Подготовка точек: вычисляем eloAfter из текущего ELO назад через elo_delta
        var su = state.user || {};
        var currentElo = su.elo || 0;
        var pts = items.map(function(m) {
          return {
            date: m.finished_at ? new Date(m.finished_at * 1000) : new Date(),
            map: m.map || '—',
            eloDelta: m.elo_delta || 0,
            won: m.won
          };
        }).sort(function(a, b) { return a.date - b.date; });

        var runningElo = currentElo;
        for (var i = pts.length - 1; i >= 0; i--) {
          pts[i].eloAfter = runningElo;
          runningElo -= pts[i].eloDelta;
        }

        pts = pts.filter(function(p) { return p.eloAfter != null; });

        if (pts.length < 2) {
          var msg2 = document.createElement('div');
          msg2.style.cssText = 'text-align:center;color:var(--muted);font-size:12px;padding:16px 0';
          msg2.textContent = 'Недостаточно данных для графика';
          wrap.appendChild(msg2);
          sheet.appendChild(wrap);
          return;
        }

        var peakIndex = 0;
        var peakElo = pts[0].eloAfter;
        for (var i = 1; i < pts.length; i++) {
          if (pts[i].eloAfter > peakElo) {
            peakElo = pts[i].eloAfter;
            peakIndex = i;
          }
        }
        var currentEloCalc = pts[pts.length - 1].eloAfter;
        var lost = peakElo - currentEloCalc;
        var lastIndex = pts.length - 1;
        var matchesSincePeak = lastIndex - peakIndex;

        var firstLossIndex = null;
        for (var i = peakIndex + 1; i < pts.length; i++) {
          if (pts[i].eloDelta < 0) {
            firstLossIndex = i;
            break;
          }
        }

        var peakLine = document.createElement('div');
        peakLine.style.cssText = 'display:flex;justify-content:space-between;align-items:center;margin-bottom:6px';
        var peakText = document.createElement('div');
        peakText.style.cssText = 'font-family:var(--font-num);font-weight:900;font-size:18px;color:var(--amber)';
        peakText.textContent = 'Пик: ' + peakElo;
        var statusText = document.createElement('div');
        statusText.style.cssText = 'font-family:var(--font-num);font-weight:900;font-size:14px';
        if (lost > 0) {
          statusText.textContent = '▼ ' + lost + ' от пика';
          statusText.style.color = 'var(--red)';
        } else {
          statusText.textContent = '▲ на пике';
          statusText.style.color = 'var(--green)';
        }
        peakLine.appendChild(peakText);
        peakLine.appendChild(statusText);
        wrap.appendChild(peakLine);

        var chartWrap = document.createElement('div');
        chartWrap.style.cssText = 'position:relative;height:120px;width:100%;touch-action:pan-y';
        var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('width', '100%');
        svg.setAttribute('height', '100');
        svg.setAttribute('viewBox', '0 0 100 100');
        svg.style.cssText = 'display:block;width:100%;height:100px';

        var minELO = peakElo - 200;
        var maxELO = peakElo;
        var range = maxELO - minELO || 100;
        function yFor(elo) { return 100 - ((elo - minELO) / range) * 80; }

        if (peakIndex < lastIndex) {
          var area = document.createElementNS('http://www.w3.org/2000/svg', 'path');
          var d = 'M ' + (peakIndex / lastIndex) * 100 + ' 100 L ';
          var afterPts = pts.slice(peakIndex);
          afterPts.forEach(function(p, idx) {
            var x = ((peakIndex + idx) / lastIndex) * 100;
            var y = yFor(p.eloAfter);
            d += x + ' ' + y + ' ';
          });
          d += '100 100 Z';
          area.setAttribute('d', d);
          area.setAttribute('fill', 'rgba(255, 77, 77, 0.07)');
          area.setAttribute('stroke', 'none');
          svg.appendChild(area);
        }

        var line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        var ld = '';
        pts.forEach(function(p, idx) {
          var x = (idx / lastIndex) * 100;
          var y = yFor(p.eloAfter);
          ld += (idx === 0 ? 'M' : 'L') + ' ' + x + ' ' + y + ' ';
        });
        line.setAttribute('d', ld);
        line.setAttribute('fill', 'none');
        line.setAttribute('stroke', peakIndex > 0 ? 'var(--amber)' : 'var(--red)');
        line.setAttribute('stroke-width', '2');
        line.setAttribute('stroke-linecap', 'round');
        line.setAttribute('stroke-linejoin', 'round');
        svg.appendChild(line);

        pts.forEach(function(p, idx) {
          var x = (idx / lastIndex) * 100;
          var y = yFor(p.eloAfter);
          var isPeak = (idx === peakIndex);
          var circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
          circle.setAttribute('cx', x);
          circle.setAttribute('cy', y);
          circle.setAttribute('r', isPeak ? 3.5 : 2);
          circle.setAttribute('fill', isPeak ? '#FFFFFF' : (idx <= peakIndex ? 'var(--amber)' : 'var(--red)'));
          circle.setAttribute('stroke', '#0B0B0F');
          circle.setAttribute('stroke-width', isPeak ? 1.5 : 1);
          circle.style.cursor = 'pointer';
          circle.style.touchAction = 'pan-y';
          circle.setAttribute('data-idx', idx);
          circle.setAttribute('role', 'button');
          circle.setAttribute('tabindex', '0');

          function showTip(idx) {
            var p = pts[idx];
            var deltaStr = p.eloDelta > 0 ? '+' + p.eloDelta : (p.eloDelta < 0 ? String(p.eloDelta) : '±0');
            var deltaColor = p.eloDelta > 0 ? 'var(--green)' : (p.eloDelta < 0 ? 'var(--red)' : 'var(--muted)');
            var dStr = p.date ? p.date.toLocaleDateString('ru-RU') : '';
            var tip = document.getElementById('patch-peak-elo-tip');
            if (tip) tip.remove();
            tip = document.createElement('div');
            tip.id = 'patch-peak-elo-tip';
            tip.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);background:rgba(10,9,12,.95);border:1px solid var(--glass-border);border-radius:12px;padding:14px;z-index:200;min-width:240px;text-align:center;box-shadow:0 8px 24px rgba(0,0,0,.4)';
            tip.innerHTML =
              '<div style="font-weight:700;font-size:14px;color:var(--text);margin-bottom:6px">' + dStr + ' · ' + p.map + '</div>' +
              '<div style="font-size:12px;color:' + deltaColor + ';font-weight:800">' + deltaStr + ' ELO</div>' +
              '<div style="font-size:12px;color:var(--muted);margin-top:4px">→ ' + p.eloAfter + ' ELO</div>' +
              (idx > peakIndex ? '<div style="font-size:12px;color:var(--muted);margin-top:4px">fromPeak ' + (p.eloAfter - peakElo) + ' от пика</div>' : '') +
              '<div style="margin-top:10px"><button id="patch-peak-tip-close" style="background:var(--amber);color:#1a0b00;border:none;border-radius:8px;padding:6px 14px;font-weight:800;font-size:13px;cursor:pointer">Закрыть</button></div>';
            document.body.appendChild(tip);
            document.getElementById('patch-peak-tip-close').addEventListener('click', function() { tip.remove(); });
            tip.addEventListener('click', function(ev) { if (ev.target === tip) tip.remove(); });
          }

          circle.addEventListener('click', function() { showTip(idx); });
          circle.addEventListener('keydown', function(ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); showTip(idx); } });
          svg.appendChild(circle);
        });

        if (peakIndex >= 0) {
          var px = (peakIndex / lastIndex) * 100;
          var py = yFor(peakElo);
          var peakLabel = document.createElementNS('http://www.w3.org/2000/svg', 'text');
          peakLabel.setAttribute('x', px);
          peakLabel.setAttribute('y', py - 8);
          peakLabel.setAttribute('text-anchor', 'middle');
          peakLabel.setAttribute('font-size', '10');
          peakLabel.setAttribute('fill', 'var(--amber)');
          peakLabel.setAttribute('font-weight', '900');
          peakLabel.textContent = 'ПИК';
          svg.appendChild(peakLabel);
        }

        chartWrap.appendChild(svg);
        wrap.appendChild(chartWrap);

        var barWrap = document.createElement('div');
        barWrap.style.cssText = 'display:flex;align-items:center;gap:6px';
        var bar = document.createElement('div');
        bar.style.cssText = 'flex:1;height:6px;background:rgba(255,255,255,.08);border-radius:3px;overflow:hidden;position:relative';
        var fillLost = document.createElement('div');
        fillLost.style.cssText = 'position:absolute;top:0;left:0;right:' + ((matchesSincePeak / lastIndex) * 100) + '%;bottom:0;background:linear-gradient(90deg, transparent 0%, rgba(255,77,77,.5) 100%)';
        var fillTotal = document.createElement('div');
        fillTotal.style.cssText = 'position:absolute;top:0;left:0;right:0;bottom:0;background:repeating-linear-gradient(90deg, rgba(255,210,122,.3) 0, rgba(255,210,122,.3) 4px, transparent 4px, transparent 8px)';
        bar.appendChild(fillTotal);
        bar.appendChild(fillLost);
        barWrap.appendChild(bar);
        var barLabel = document.createElement('div');
        barLabel.style.cssText = 'font-family:var(--font-num);font-size:11px;color:var(--muted);white-space:nowrap';
        barLabel.textContent = lost > 0 ? (lost + ' ELO потеряно') : 'На пике';
        barWrap.appendChild(barLabel);
        wrap.appendChild(barWrap);

        var lossNote = document.createElement('div');
        lossNote.style.cssText = 'font-size:12px;color:var(--muted);text-align:center';
        if (firstLossIndex != null) {
          var fl = pts[firstLossIndex];
          var dStr = fl.date ? fl.date.toLocaleDateString('ru-RU') : '';
          var deltaStr = fl.eloDelta < 0 ? String(fl.eloDelta) : '±0';
          lossNote.textContent = 'Падение началось ' + dStr + ' · ' + fl.map + ' · ' + deltaStr + ' ELO. С пика потеряно ' + lost + ' ELO за ' + matchesSincePeak + ' матчей';
          lossNote.style.cursor = 'pointer';
          lossNote.addEventListener('click', function() {
            var circles = svg.querySelectorAll('circle');
            if (circles[firstLossIndex]) circles[firstLossIndex].click();
          });
        } else {
          lossNote.textContent = 'Вы на пике: ELO ещё не падал';
          lossNote.style.color = 'var(--green)';
        }
        wrap.appendChild(lossNote);

        sheet.appendChild(wrap);
      }

      window.__patch.patchPeakElo = function patchPeakElo() {
        try {
          var sheet = patchFindSheetByTitle('Пиковый ELO');
          if (!sheet) return;
          if (!sheet.isConnected) return;
          if (sheet.dataset.patchPeakElo === 'done') return;

          patchInfo.peakElo.found = true;

          var su = state.user || {};
          var peak = su.peakElo || su.elo || 0;
          var cur = su.elo || 0;

          if (typeof api !== 'function') {
            patchRenderPeakEloGraph(sheet, [], null);
            sheet.dataset.patchPeakElo = 'done';
            return;
          }

          api('GET', '/api/me/history', null).then(function(res) {
            var items = [];
            var error = null;
            var status = res && res.status;
            if (res && res.status === 200 && res.body && res.body.ok) {
              items = res.body.items || [];
            } else {
              error = 'HTTP ' + status + ': ' + (res && res.body && res.body.error ? res.body.error : 'unknown');
            }
            patchRenderPeakEloGraph(sheet, items, error);
            sheet.dataset.patchPeakElo = error ? 'error' : 'done';
            patchInfo.peakElo.matches = items.length;
            patchInfo.peakElo.error = error;
            patchInfo.peakElo.status = status;
            patchInfo.history.loaded = true;
            patchInfo.history.items = items.length;
            patchInfo.history.error = error;
            patchDebugLog('Пиковый ELO: URL=/api/me/history status=' + status + ' матчей=' + items.length + (error ? ' ошибка=' + error : ''));
            patchDebugRender();
          }).catch(function(e) {
            var msg = e && e.message ? e.message : String(e);
            patchRenderPeakEloGraph(sheet, [], msg);
            sheet.dataset.patchPeakElo = 'error';
            patchInfo.peakElo.error = msg;
            patchInfo.peakElo.status = null;
            patchInfo.history.loaded = true;
            patchInfo.history.items = 0;
            patchInfo.history.error = msg;
            patchDebugLog('Пиковый ELO: ошибка загрузки истории: ' + msg);
            patchDebugRender();
          });
        } catch(e) {
          patchDebugLog('Пиковый ELO: исключение: ' + (e && e.message ? e.message : String(e)));
        }
      };

    } catch(e) {
      patchDebugLog('Пиковый ELO: общая ошибка инициализации: ' + (e && e.message ? e.message : String(e)));
    }
  })();

  // ===== Этап 2: «Время на Flare» — ромбы вместо капель =====
  (function() {
    try {
      window.__patch.patchTimeFlare = function patchTimeFlare() {
        try {
          var sheet = patchFindSheetByTitle('Время на Flare');
          if (!sheet) return;
          if (sheet.dataset.patchTimeFlare === 'done') return;

          // ---------- Скрыть старые элементы (через data-patch-hidden, CSS делает display:none) ----------
          var removed = 0;

          function hideOld(el) {
            if (el && !el.dataset.patchHidden) {
              el.dataset.patchHidden = 'true';
              removed++;
            }
          }

          // 1. Шкала прогресса — ищем по 높이 10px (надёжнее, чем позиция)
          var oldScale = sheet.querySelector('div[style*="height:10px"]');
          hideOld(oldScale);

          // 2. Капли/огни (класс .ember)
          var embers = sheet.querySelectorAll('.ember');
          for (var e = 0; e < embers.length; e++) { hideOld(embers[e]); }

          // 3. Засечки на старой шкале — span с left:% в инлайсном стиле
          var oldTicks = sheet.querySelectorAll('span[style*="left:"]');
          for (var t = 0; t < oldTicks.length; t++) { hideOld(oldTicks[t]); }

          // 4. Старые метки вех — span с текстом "24ч", "42ч" и т.д.
          var oldLabels = sheet.querySelectorAll('span');
          for (var l = oldLabels.length - 1; l >= 0; l--) {
            var t = (oldLabels[l].textContent || '').trim();
            if (/^\d{2}ч$/.test(t)) { hideOld(oldLabels[l]); }
          }

          // 5. Контейнер тиков (flex-контейнер с метками вех)
          var ticksContainer = sheet.querySelector('div[style*="justify-content:space-between"]');
          hideOld(ticksContainer);

          // 6. Старая подсказка "До N ч: X ч" или "Все вехи пройдены" (по тексту, среди div)
          var allDivs = sheet.querySelectorAll('div');
          for (var d = allDivs.length - 1; d >= 0; d--) {
            var txt = (allDivs[d].textContent || '').trim();
            if ((txt.indexOf('До ') === 0 && txt.indexOf('ч') > 0) || txt === 'Все вехи пройдены') {
              if (!allDivs[d].classList.contains('patch-time-hint')) {
                hideOld(allDivs[d]);
              }
            }
          }

          patchInfo.timeFlare.found = true;
          patchInfo.timeFlare.removed = removed;

          patchDebugLog('Время на Flare: найдено=' + !!sheet +
            ' скрыто_элементов=' + removed);

          // ---------- Данные ----------
          var su = state.user || {};
          // Часы из того же источника, что и в app.js openTimePanel
          var hoursRaw = su.playHours != null ? su.playHours : (su.playDays || 0) * 24;
          var hours = Math.floor(hoursRaw); // округляем до целых вниз
          patchInfo.timeFlare.hours = hours;
          var milestones = [24, 42, 62, 72, 82, 100];

          // Удалить предыдущую версию патча, если была
          var existingScale = sheet.querySelector('#patch-time-scale');
          if (existingScale) existingScale.remove();
          var existingHint = sheet.querySelector('.patch-time-hint');
          if (existingHint) existingHint.remove();

          var scaleWrap = document.createElement('div');
          scaleWrap.id = 'patch-time-scale';
          scaleWrap.className = 'patch-time-scale-wrap';
          scaleWrap.style.cssText = 'margin-top:10px';

          // Шкала прогресса
          var scale = document.createElement('div');
          scale.className = 'patch-time-scale';
          scale.style.cssText = 'position:relative;height:10px;border-radius:5px;background:rgba(255,255,255,.10);overflow:hidden';
          var fill = document.createElement('span');
          fill.className = 'patch-time-scale-fill';
          fill.style.cssText = 'position:absolute;inset:0 auto 0 0;width:' + Math.min(100, hours/100*100) + '%;border-radius:5px;background:linear-gradient(90deg,var(--accent),#FF4A1A)';
          scale.appendChild(fill);

          // Засечки строго по процентам ширины
          milestones.forEach(function(m) {
            var tick = document.createElement('span');
            tick.className = 'patch-time-tick';
            tick.style.cssText = 'position:absolute;left:' + m + '%;top:50%;transform:translate(-50%,-50%);width:2px;height:16px;background:rgba(255,255,255,.3);pointer-events:none';
            scale.appendChild(tick);
          });

          scaleWrap.appendChild(scale);

          // Сетка вех: 6 равных колонок, box-sizing чтобы не выходило за край
          var grid = document.createElement('div');
          grid.className = 'patch-time-grid';
          grid.style.cssText = 'display:grid;grid-template-columns:repeat(6,1fr);gap:0;padding-top:8px;overflow:hidden;box-sizing:border-box';

          var nextMilestone = null;
          for (var m = 0; m < milestones.length; m++) {
            if (hours < milestones[m]) { nextMilestone = milestones[m]; break; }
          }

          milestones.forEach(function(m, idx) {
            var done = hours >= m;
            var isNext = (nextMilestone === m);

            var col = document.createElement('div');
            col.className = 'patch-time-col';
            col.style.cssText = 'display:flex;flex-direction:column;align-items:center;min-width:0;box-sizing:border-box;max-width:100%';

            // Ромб (SVG)
            var diamondWrap = document.createElement('div');
            diamondWrap.className = 'patch-time-diamond-wrap';
            diamondWrap.style.cssText = 'position:relative;width:28px;height:28px;display:flex;align-items:center;justify-content:center';

            var diamond = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
            diamond.setAttribute('viewBox', '0 0 24 24');
            diamond.setAttribute('width', '24');
            diamond.setAttribute('height', '24');
            diamond.style.cssText = 'transform:rotate(45deg)';
            var diamondPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            if (done) {
              diamondPath.setAttribute('d', 'M12 1 L23 12 L12 23 L1 12 Z');
              diamondPath.setAttribute('fill', 'var(--amber)');
              diamondPath.setAttribute('stroke', 'var(--amber)');
              diamondPath.setAttribute('stroke-width', '1.5');
            } else {
              diamondPath.setAttribute('d', 'M12 1 L23 12 L12 23 L1 12 Z');
              diamondPath.setAttribute('fill', 'transparent');
              diamondPath.setAttribute('stroke', 'rgba(255,255,255,.25)');
              diamondPath.setAttribute('stroke-width', '1.5');
            }
            diamond.appendChild(diamondPath);

            // Галочка внутри для пройденных (SVG path, не текст "L")
            if (done) {
              var check = document.createElementNS('http://www.w3.org/2000/svg', 'path');
              check.setAttribute('d', 'M7 11.5 L11.5 16 L17.5 7');
              check.setAttribute('fill', 'none');
              check.setAttribute('stroke', '#1a0b00');
              check.setAttribute('stroke-width', '2.5');
              check.setAttribute('stroke-linecap', 'round');
              check.setAttribute('stroke-linejoin', 'round');
              check.style.transform = 'rotate(-45deg)';
              check.style.transformOrigin = 'center';
              diamond.appendChild(check);
            }

            if (isNext) {
              diamond.style.animation = 'patchDiamondPulse 2s ease-in-out infinite';
            }

            diamondWrap.appendChild(diamond);
            col.appendChild(diamondWrap);

            // Подпись вехи
            var label = document.createElement('div');
            label.className = 'patch-time-label';
            label.style.cssText = 'font-size:10px;margin-top:4px;white-space:nowrap;text-align:center;color:' + (done ? 'var(--amber)' : 'var(--muted)');
            label.textContent = m + 'ч';
            col.appendChild(label);

            // Подпись бонуса
            var bonus = document.createElement('div');
            bonus.className = 'patch-time-bonus';
            bonus.style.cssText = 'font-size:9px;margin-top:1px;white-space:nowrap;text-align:center;color:var(--amber);font-weight:700';
            bonus.textContent = '+10 F';
            col.appendChild(bonus);

            grid.appendChild(col);
          });

          scaleWrap.appendChild(grid);

          // Подсказка до следующей вехи — отступ не меньше 12px
          var hint = document.createElement('div');
          hint.className = 'patch-time-hint';
          hint.style.cssText = 'font-size:12px;color:var(--muted);text-align:center;margin-top:12px';
          if (nextMilestone) {
            var remaining = Math.ceil(nextMilestone - hoursRaw); // Math.ceil для остатка, без дробей
            hint.textContent = 'До ' + nextMilestone + ' ч: ' + Math.max(0, remaining) + ' ч';
          } else {
            hint.textContent = 'Все вехи пройдены';
          }
          scaleWrap.appendChild(hint);

          sheet.appendChild(scaleWrap);
          sheet.dataset.patchTimeFlare = 'done';
          patchDebugLog('Время на Flare: часы=' + hours + ' (raw=' + hoursRaw + ') след_веха=' + nextMilestone);
          patchDebugRender();
        } catch(e) {
          patchDebugLog('Время на Flare: ошибка: ' + (e && e.message ? e.message : String(e)));
          patchDebugRender();
        }
      };

      // Анимация пульсации следующего ромба
      var style = document.createElement('style');
      style.textContent = '@keyframes patchDiamondPulse { 0%,100% { opacity: 1; transform: rotate(45deg) scale(1); } 50% { opacity: 0.6; transform: rotate(45deg) scale(1.15); } }';
      document.head.appendChild(style);

      window.__patch.patchTimeFlare();

    } catch(e) {
      patchDebugLog('Время на Flare: ошибка инициализации: ' + (e && e.message ? e.message : String(e)));
    }
  })();

  // ===== Этап 3: «Пиковый K/D» — шкала из 6 сегментов =====
  (function() {
    try {
      window.__patch.patchKdScale = function patchKdScale() {
        try {
          var sheet = patchFindSheetByTitle('Пиковый K/D');
          if (!sheet) return;
          if (sheet.dataset.patchKd === 'done') return;

          var embers = sheet.querySelectorAll('.ember');
          for (var e = 0; e < embers.length; e++) {
            embers[e].style.display = 'none';
          }

          patchDebugLog('Пиковый K/D: найдено=' + !!sheet + ' частиц_скрыто=' + embers.length);

          var su = state.user || {};
          var kd = Math.round((su.kd != null ? su.kd : 0) * 100) / 100;
          var zones = [
            { label: '0.9', color: '#E5484D' },
            { label: '1.0', color: '#D9772F' },
            { label: '1.1', color: '#E9A23B' },
            { label: '1.2', color: '#FF8A2A' },
            { label: '1.3', color: '#FF6A1A' },
            { label: '1.4+', color: '#FF3B1A' }
          ];
          var zoneLabels = ['Ниже нормы', 'Норма', 'Хорошо', 'Сильно', 'Топ'];

          var existingScale = sheet.querySelector('#patch-kd-scale');
          if (existingScale) existingScale.remove();

          var scaleWrap = document.createElement('div');
          scaleWrap.id = 'patch-kd-scale';
          scaleWrap.style.cssText = 'margin-top:10px;display:flex;flex-direction:column;gap:8px';

          var bar = document.createElement('div');
          bar.style.cssText = 'display:flex;height:12px;border-radius:6px;overflow:hidden;background:rgba(255,255,255,.08)';
          zones.forEach(function(z, i) {
            var seg = document.createElement('div');
            seg.style.cssText = 'flex:1;background:' + z.color + ';transition:opacity .3s';
            if (kd < parseFloat(z.label) + (i === zones.length - 1 ? 1 : 0)) {
              seg.style.opacity = '0.25';
            }
            bar.appendChild(seg);
          });
          scaleWrap.appendChild(bar);

          var labels = document.createElement('div');
          labels.style.cssText = 'display:flex;justify-content:space-between;font-size:10px;color:var(--muted)';
          zones.forEach(function(z) {
            var lbl = document.createElement('span');
            lbl.textContent = z.label;
            labels.appendChild(lbl);
          });
          scaleWrap.appendChild(labels);

          var status = document.createElement('div');
          status.style.cssText = 'font-size:12px;color:var(--muted);text-align:center';
          var idx = zones.findIndex(function(z) { return kd < parseFloat(z.label) + (zones.indexOf(z) === zones.length - 1 ? 1 : 0); });
          var zoneName = zoneLabels[Math.max(0, idx)] || zoneLabels[zoneLabels.length - 1];
          status.textContent = 'Ваш K/D: ' + kd + ' — ' + zoneName;
          scaleWrap.appendChild(status);

          sheet.appendChild(scaleWrap);
          sheet.dataset.patchKd = 'done';
          patchInfo.peakKd.found = true;
          patchInfo.peakKd.kd = kd;
          patchDebugLog('Пиковый K/D: kd=' + kd + ' зона=' + zoneName);
          patchDebugRender();
        } catch(e) {
          patchDebugLog('Пиковый K/D: ошибка: ' + (e && e.message ? e.message : String(e)));
          patchDebugRender();
        }
      };

      window.__patch.patchKdScale();

    } catch(e) {
      patchDebugLog('Пиковый K/D: общая ошибка инициализации: ' + (e && e.message ? e.message : String(e)));
    }
  })();

  // ===== Запуск при изменении DOM профиля =====
  (function() {
    try {
      var timer = null;
      function schedule() {
        if (timer) clearTimeout(timer);
        timer = setTimeout(function() {
          try { window.__patch.patchPeakElo && window.__patch.patchPeakElo(); } catch(e) {}
          try { window.__patch.patchTimeFlare && window.__patch.patchTimeFlare(); } catch(e) {}
          try { window.__patch.patchKdScale && window.__patch.patchKdScale(); } catch(e) {}
        }, 300);
      }

      // Наблюдатель за #screen-profile (если уже есть в DOM)
      var profileRoot = document.getElementById('screen-profile');
      if (profileRoot) {
        var obs = new MutationObserver(function(muts) {
          schedule();
        });
        obs.observe(profileRoot, { childList: true, subtree: true });
      }

      // Fallback: если #screen-profile ещё не появился, наблюдаем за body
      if (!profileRoot) {
        var bodyObs = new MutationObserver(function(muts) {
          var pr = document.getElementById('screen-profile');
          if (pr) {
            schedule();
            bodyObs.disconnect();
            // Также ставим постоянный наблюдатель на профиль
            var profObs = new MutationObserver(function(m) { schedule(); });
            profObs.observe(pr, { childList: true, subtree: true });
          }
        });
        bodyObs.observe(document.documentElement, { childList: true, subtree: true });
      }

      // Периодическая проверка — работает дольше, чтобы успеть поймать отрисовку профиля
      var checkInterval = setInterval(function() {
        try { window.__patch.patchPeakElo && window.__patch.patchPeakElo(); } catch(e) {}
        try { window.__patch.patchTimeFlare && window.__patch.patchTimeFlare(); } catch(e) {}
        try { window.__patch.patchKdScale && window.__patch.patchKdScale(); } catch(e) {}
      }, 500);
      setTimeout(function() { clearInterval(checkInterval); }, 30000);

      // Запуск сразу
      schedule();

    } catch(e) {
      patchDebugLog('Наблюдатель профиля: ошибка: ' + (e && e.message ? e.message : String(e)));
    }
  })();

  } catch(e) {}
})();
