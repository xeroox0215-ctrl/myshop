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
    } catch(e) {}
    return null;
  }

  // ===== Этап 3: пауза анимации фона при скролле =====
  (function() {
    try {
      var _patchScrollTimer = 0;
      window.addEventListener('scroll', function() {
        document.body.classList.add('is-scrolling');
        clearTimeout(_patchScrollTimer);
        _patchScrollTimer = setTimeout(function() {
          document.body.classList.remove('is-scrolling');
        }, 150);
      }, { passive: true });
    } catch(e) {}
  })();

  // ===== Этап 3: картинки карт и сторон: width/height, loading="lazy", decoding="async" =====
  (function() {
    try {
      function patchOptimizeImages() {
        document.querySelectorAll('img[src*="assets/maps/"], img[src*="assets/sides/"]').forEach(function(img) {
          try {
            if (!img.getAttribute('width')) {
              img.setAttribute('width', '600');
              img.setAttribute('height', '337');
            }
            if (!img.getAttribute('loading')) img.setAttribute('loading', 'lazy');
            if (!img.getAttribute('decoding')) img.setAttribute('decoding', 'async');
          } catch(e2) {}
        });
      }
      patchOptimizeImages();
      setInterval(patchOptimizeImages, 1500);
    } catch(e) {}
  })();

  // ===== Этап 4: «Пиковый ELO» — добавить график к существующей панели =====
  (function() {
    try {
      var svgNS = 'http://www.w3.org/2000/svg';

      function patchRenderPeakEloGraph(sheet, items) {
        if (!sheet) return;
        var existing = sheet.querySelector('#patch-peak-elo-graph');
        if (existing) existing.remove();

        var wrap = document.createElement('div');
        wrap.id = 'patch-peak-elo-graph';
        wrap.style.cssText = 'margin-top:10px;display:flex;flex-direction:column;gap:8px';

        if (!items || items.length < 2) {
          var msg = document.createElement('div');
          msg.style.cssText = 'text-align:center;color:var(--muted);font-size:12px;padding:16px 0';
          msg.textContent = 'История матчей загружается / недоступна';
          wrap.appendChild(msg);
          sheet.appendChild(wrap);
          return;
        }

        var pts = items.map(function(m) {
          return {
            date: m.finished_at ? new Date(m.finished_at * 1000) : new Date(),
            map: m.map || '—',
            eloDelta: m.elo_delta || 0,
            eloAfter: m.elo_after != null ? m.elo_after : null
          };
        }).filter(function(p) { return p.eloAfter != null; }).sort(function(a, b) { return a.date - b.date; });

        if (pts.length < 2) {
          var msg2 = document.createElement('div');
          msg2.style.cssText = 'text-align:center;color:var(--muted);font-size:12px;padding:16px 0';
          msg2.textContent = 'История матчей загружается / недоступна';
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
        var currentElo = pts[pts.length - 1].eloAfter;
        var lost = peakElo - currentElo;
        var lastIndex = pts.length - 1;
        var matchesSincePeak = lastIndex - peakIndex;

        var firstLossIndex = null;
        for (var i = peakIndex + 1; i < pts.length; i++) {
          if (pts[i].eloDelta < 0) {
            firstLossIndex = i;
            break;
          }
        }

        // Статус пика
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

        // SVG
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

        // Область после пика (красная 7%)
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

        // Линия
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

        // Точки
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

        // Подпись пика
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

        // Полоска шкалы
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

        // Строка о начале падения
        var lossNote = document.createElement('div');
        lossNote.style.cssText = 'font-size:12px;color:var(--text);margin-top:6px;line-height:1.4';
        var firstLossIndex = null;
        for (var i = peakIndex + 1; i < pts.length; i++) {
          if (pts[i].eloDelta < 0) {
            firstLossIndex = i;
            break;
          }
        }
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

        // Скрыть старую подпись про шкалу, если график нарисован
        var oldSubs = sheet.querySelectorAll('div');
        for (var k = 0; k < oldSubs.length; k++) {
          var txt = oldSubs[k].textContent || '';
          if (txt.indexOf('шкала удерживается') >= 0 || txt.indexOf('до пика ') >= 0) {
            oldSubs[k].style.display = 'none';
          }
        }
      }

      window.__patch.patchPeakElo = function patchPeakElo() {
        try {
          var sheet = patchFindSheetByTitle('Пиковый ELO');
          if (!sheet) return;
          if (sheet.dataset.patchPeakElo === 'done') return;

          var su = state.user || {};
          var peak = su.peakElo || su.elo || 0;
          var cur = su.elo || 0;

          if (typeof api !== 'function') {
            patchRenderPeakEloGraph(sheet, []);
            sheet.dataset.patchPeakElo = 'done';
            return;
          }

          api('GET', '/api/me/history', null).then(function(res) {
            var items = [];
            if (res && res.status === 200 && res.body && res.body.ok) {
              items = res.body.items || [];
            }
            patchRenderPeakEloGraph(sheet, items);
            sheet.dataset.patchPeakElo = 'done';
            patchDebugLog('Пиковый ELO: найдено=' + !!sheet + ' матчей=' + items.length + ' график=' + (items.length >= 2));
          }).catch(function(e) {
            patchRenderPeakEloGraph(sheet, []);
            sheet.dataset.patchPeakElo = 'done';
            patchDebugLog('Пиковый ELO: ошибка загрузки истории: ' + (e && e.message ? e.message : String(e)));
          });
        } catch(e) {
          patchDebugLog('Пиковый ELO: исключение: ' + (e && e.message ? e.message : String(e)));
        }
      };

      window.__patch.patchPeakElo();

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

          // Скрыть существующие капли (элементы с классом 'ember')
          var embers = sheet.querySelectorAll('.ember');
          for (var e = 0; e < embers.length; e++) {
            embers[e].style.display = 'none';
          }

          patchDebugLog('Время на Flare: найдено=' + !!sheet + ' капель_скрыто=' + embers.length);

          var su = state.user || {};
          var hours = su.playHours != null ? su.playHours : (su.playDays || 0) * 24;
          var milestones = [24, 42, 62, 72, 82, 100];

          // Найти existing scale
          var existingScale = sheet.querySelector('#patch-time-scale');
          if (existingScale) existingScale.remove();

          var scaleWrap = document.createElement('div');
          scaleWrap.id = 'patch-time-scale';
          scaleWrap.style.cssText = 'margin-top:10px;display:flex;flex-direction:column;gap:8px';

          var scale = document.createElement('div');
          scale.style.cssText = 'position:relative;height:10px;border-radius:5px;background:rgba(255,255,255,.10);overflow:visible';
          var fill = document.createElement('span');
          fill.style.cssText = 'position:absolute;inset:0 auto 0 0;width:' + Math.min(100, hours/100*100) + '%;border-radius:5px;background:linear-gradient(90deg,var(--accent),#FF4A1A)';
          scale.appendChild(fill);

          var nextMilestone = null;
          for (var m = 0; m < milestones.length; m++) {
            if (hours < milestones[m]) { nextMilestone = milestones[m]; break; }
          }
          var pctDone = Math.min(100, hours/100*100);

          milestones.forEach(function(m) {
            var done = hours >= m;
            var tickWrap = document.createElement('div');
            tickWrap.style.cssText = 'position:absolute;left:' + m + '%;top:-6px;width:24px;display:flex;flex-direction:column;align-items:center';
            var diamond = document.createElement('div');
            diamond.style.cssText = 'width:14px;height:14px;background:' + (done ? 'var(--amber)' : 'transparent') + ';border:1px solid ' + (done ? 'var(--amber)' : 'rgba(255,255,255,.25)') + ';border-radius:2px;transform:rotate(45deg);box-sizing:border-box';
            if (done) {
              var check = document.createElement('div');
              check.style.cssText = 'position:absolute;top:2px;left:3px;width:6px;height:6px;border:2px solid #1a0b00;border-top:none;border-right:none;transform:rotate(-45deg)';
              diamond.appendChild(check);
            }
            if (!done && nextMilestone === m) {
              diamond.style.animation = 'patchDiamondPulse 2s ease-in-out infinite';
            }
            tickWrap.appendChild(diamond);
            var label = document.createElement('div');
            label.style.cssText = 'font-size:10px;color:' + (done ? 'var(--amber)' : 'var(--muted)') + ';margin-top:2px;white-space:nowrap';
            label.textContent = '+10 F';
            tickWrap.appendChild(label);
            scale.appendChild(tickWrap);
          });
          scaleWrap.appendChild(scale);

          // Подсказка до следующей вехи
          var hint = document.createElement('div');
          hint.style.cssText = 'font-size:12px;color:var(--muted);text-align:center';
          if (nextMilestone) {
            hint.textContent = 'До ' + nextMilestone + ' ч: ' + Math.max(0, nextMilestone - hours) + ' ч';
          } else {
            hint.textContent = 'Все вехи пройдены';
          }
          scaleWrap.appendChild(hint);

          sheet.appendChild(scaleWrap);
          sheet.dataset.patchTimeFlare = 'done';
          patchDebugLog('Время на Flare: часы=' + hours + ' след_веха=' + nextMilestone);
        } catch(e) {
          patchDebugLog('Время на Flare: ошибка: ' + (e && e.message ? e.message : String(e)));
        }
      };

      // добавить анимацию пульсации алмаза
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

          // Скрыть существующую дугу и частицы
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
          scaleWrap.style.cssText = 'margin-top:12px;display:flex;flex-direction:column;gap:8px';

          var zonesWrap = document.createElement('div');
          zonesWrap.style.cssText = 'display:flex;gap:2px';

          var zoneWidth = 100 / zones.length;
          zones.forEach(function(z, i) {
            var zone = document.createElement('div');
            zone.style.cssText = 'flex:1;height:10px;background:' + z.color + ';border-radius:2px';
            zonesWrap.appendChild(zone);

            var label = document.createElement('div');
            label.style.cssText = 'flex:1;font-size:10px;color:var(--muted);text-align:center;margin-top:2px';
            label.textContent = z.label;
            zonesWrap.appendChild(label);
          });

          // Маркер текущего значения
          var kdZoneIndex = Math.min(zones.length - 1, Math.max(0, Math.floor((kd - 0.9) / 0.1)));
          var markerWrap = document.createElement('div');
          markerWrap.style.cssText = 'position:relative;height:16px';
          var marker = document.createElement('div');
          marker.style.cssText = 'position:absolute;left:' + (kdZoneIndex * zoneWidth + zoneWidth / 2) + '%;top:-8px;width:10px;height:10px;border:2px solid #fff;border-radius:50%;background:#0B0B0F;box-shadow:0 0 8px rgba(255,255,255,.4)';
          markerWrap.appendChild(marker);
          zonesWrap.appendChild(markerWrap);

          scaleWrap.appendChild(zonesWrap);

          var statusText = document.createElement('div');
          statusText.style.cssText = 'font-weight:900;font-size:14px;text-align:center;color:' + (kd < 0.95 ? '#E5484D' : kd < 1.05 ? '#D9772F' : kd < 1.15 ? '#E9A23B' : kd < 1.25 ? '#FF8A2A' : kd < 1.35 ? '#FF6A1A' : '#FF3B1A');
          statusText.textContent = kd < 0.95 ? 'Ниже нормы' : kd < 1.05 ? 'Норма' : kd < 1.15 ? 'Хорошо' : kd < 1.25 ? 'Сильно' : 'Топ';
          scaleWrap.appendChild(statusText);

          sheet.appendChild(scaleWrap);
          sheet.dataset.patchKd = 'done';
          patchDebugLog('Пиковый K/D: kd=' + kd + ' зона=' + kdZoneIndex);
        } catch(e) {
          patchDebugLog('Пиковый K/D: ошибка: ' + (e && e.message ? e.message : String(e)));
        }
      };

      window.__patch.patchKdScale();

    } catch(e) {
      patchDebugLog('Пиковый K/D: ошибка инициализации: ' + (e && e.message ? e.message : String(e)));
    }
  })();

  // ===== Запуск при изменении DOM профиля =====
  (function() {
    try {
      var timer = null;
      function schedule() {
        if (timer) clearTimeout(timer);
        timer = setTimeout(function() {
          // все модули сами проверяют dataset, поэтому можно вызывать повторно
          try { window.__patch.patchPeakElo && window.__patch.patchPeakElo(); } catch(e) {}
          try { window.__patch.patchTimeFlare && window.__patch.patchTimeFlare(); } catch(e) {}
          try { window.__patch.patchKdScale && window.__patch.patchKdScale(); } catch(e) {}
        }, 300);
      }

      var profileRoot = document.getElementById('screen-profile');
      if (profileRoot) {
        var obs = new MutationObserver(function(muts) {
          schedule();
        });
        obs.observe(profileRoot, { childList: true, subtree: true });
      }

      // Также периодическая проверка на случай, если профиль отрисовывается до загрузки patch.js
      var checkInterval = setInterval(function() {
        try { window.__patch.patchPeakElo && window.__patch.patchPeakElo(); } catch(e) {}
        try { window.__patch.patchTimeFlare && window.__patch.patchTimeFlare(); } catch(e) {}
        try { window.__patch.patchKdScale && window.__patch.patchKdScale(); } catch(e) {}
      }, 500);
      setTimeout(function() { clearInterval(checkInterval); }, 8000);

      // Запуск сразу
      schedule();

    } catch(e) {
      patchDebugLog('Наблюдатель профиля: ошибка: ' + (e && e.message ? e.message : String(e)));
    }
  })();

  } catch(e) {}
})();
