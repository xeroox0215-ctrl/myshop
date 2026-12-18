/* ============================================================
   Flare Faceit — Patch JS (макет v2: Время на Фларе, Пиковый ELO, Пиковый K/D)
   Весь код в try/catch, не ломает существующий код.
   ============================================================ */

(function() {
  try {

  var patchDebug = false;
  try { patchDebug = (/[?&]debug=1/).test(window.location.search || ''); } catch(e) {}

  function patchLog(msg) {
    if (!patchDebug) return;
    console.log('[PATCH] ' + msg);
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

  function patchRenderDebug() {
    if (!patchDebug) return;
    var box = document.getElementById('patch-debug-box');
    if (!box) return;
    var old = box.querySelector('.patch-debug-summary');
    if (old) old.remove();
    var lines = [
      '=== ПЛАТЧИ ПРОФИЛЯ (debug) ===',
      'Время на Flare: ' + (patchInfo.timeFlare.found ? '+' : '-') + ' часы=' + patchInfo.timeFlare.hours,
      'Пиковый ELO: ' + (patchInfo.peakElo.found ? '+' : '-') + ' статус=' + patchInfo.peakElo.status + ' матчей=' + patchInfo.peakElo.matches + (patchInfo.peakElo.error ? ' ошибка=' + patchInfo.peakElo.error : ''),
      'Пиковый K/D: ' + (patchInfo.peakKd.found ? '+' : '-') + ' K/D=' + patchInfo.peakKd.kd,
      'История матчей: ' + (patchInfo.history.loaded ? 'загружена' : 'не загружена') + ' предметов=' + patchInfo.history.items + (patchInfo.history.error ? ' ошибка=' + patchInfo.history.error : '')
    ];
    var summary = document.createElement('div');
    summary.className = 'patch-debug-summary';
    summary.style.cssText = 'margin:4px 0;padding:6px 8px;background:rgba(255,170,42,.15);border:1px solid var(--amber);border-radius:8px;font-size:11px;line-height:1.4';
    summary.textContent = lines.join('\n');
    box.insertBefore(summary, box.firstChild);
    box.style.display = 'block';
  }

  var patchInfo = {
    timeFlare: { found: false, hours: 0 },
    peakElo: { found: false, matches: 0, error: null, status: null },
    peakKd: { found: false, kd: 0 },
    history: { loaded: false, items: 0, error: null }
  };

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
    } catch(e) { return null; }
  }

  function patchClearSheet(sheet) {
    if (!sheet) return 0;
    var removed = 0;
    var children = sheet.children;
    for (var ci = children.length - 1; ci >= 1; ci--) {
      var child = children[ci];
      var isPatch = child.id && String(child.id).indexOf('patch-') === 0;
      if (!isPatch) { child.remove(); removed++; }
    }
    return removed;
  }

  // ===== Этап 2: Время на Фларе =====
  (function() {
    try {
      window.__patch.patchTimeFlare = function patchTimeFlare() {
        try {
          var sheet = patchFindSheetByTitle('Время на Flare');
          if (!sheet) return;
          patchInfo.timeFlare.found = true;

          var h = sheet.children[0];
          if (h) {
            h.textContent = 'ВРЕМЯ НА FLARE';
            h.style.cssText = 'font-weight:800;font-size:14px;letter-spacing:.1em;color:var(--amber);display:flex;align-items:center;gap:6px;margin-bottom:14px';
          }

          patchClearSheet(sheet);

          var su = state.user || {};
          var hoursRaw = su.playHours != null ? su.playHours : (su.playDays || 0) * 24;
          var hours = Math.floor(hoursRaw);
          patchInfo.timeFlare.hours = hours;
          var milestones = [24, 42, 62, 72, 82, 100];
          var nextMilestone = null;
          for (var m = 0; m < milestones.length; m++) {
            if (hours < milestones[m]) { nextMilestone = milestones[m]; break; }
          }

          var big = document.createElement('div');
          big.style.cssText = 'font-size:48px;font-weight:900;color:#FFD966;line-height:1;margin-bottom:4px';
          big.textContent = hours;
          sheet.appendChild(big);

          var sub = document.createElement('div');
          sub.style.cssText = 'font-size:16px;color:var(--text);margin-bottom:14px';
          sub.textContent = 'ч на проекте';
          sheet.appendChild(sub);

          var hintWrap = document.createElement('div');
          hintWrap.style.cssText = 'display:flex;justify-content:space-between;align-items:center;margin-bottom:14px';
          var hint = document.createElement('div');
          hint.style.cssText = 'background:rgba(255,170,42,.15);border:1px solid var(--amber);border-radius:10px;padding:10px 14px;color:#FFD966;font-size:14px;font-weight:800';
          if (nextMilestone) {
            var remaining = Math.ceil(nextMilestone - hoursRaw);
            hint.textContent = 'До ' + nextMilestone + ' ч: ' + Math.max(0, remaining) + ' ч';
          } else {
            hint.textContent = 'Все вехи пройдены';
          }
          hintWrap.appendChild(hint);
          sheet.appendChild(hintWrap);

          var scaleWrap = document.createElement('div');
          scaleWrap.style.cssText = 'display:flex;height:10px;border-radius:5px;overflow:hidden;background:rgba(255,255,255,.08);margin-bottom:16px';
          milestones.forEach(function(m) {
            var seg = document.createElement('div');
            seg.style.cssText = 'flex:1;height:100%;background:' + (hours >= m ? 'var(--amber)' : 'rgba(255,255,255,.08)');
            scaleWrap.appendChild(seg);
          });
          sheet.appendChild(scaleWrap);

          var scaleLabels = document.createElement('div');
          scaleLabels.style.cssText = 'display:flex;justify-content:space-between;font-size:10px;color:var(--muted)';
          var zero = document.createElement('div'); zero.textContent = '0';
          var hundred = document.createElement('div'); hundred.textContent = '100 ч';
          scaleLabels.appendChild(zero);
          scaleLabels.appendChild(hundred);
          sheet.appendChild(scaleLabels);

          var grid = document.createElement('div');
          grid.style.cssText = 'display:grid;grid-template-columns:repeat(6,1fr);gap:8px';
          milestones.forEach(function(m, idx) {
            var done = hours >= m;
            var isNext = (nextMilestone === m);

            var col = document.createElement('div');
            col.style.cssText = 'display:flex;flex-direction:column;align-items:center';

            var diamondWrap = document.createElement('div');
            diamondWrap.style.cssText = 'position:relative;width:44px;height:44px;display:flex;align-items:center;justify-content:center';

            var diamond = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
            diamond.setAttribute('viewBox','0 0 24 24');
            diamond.setAttribute('width','32'); diamond.setAttribute('height','32');
            diamond.style.cssText = 'transform:rotate(45deg)';
            var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            path.setAttribute('d','M12 1 L23 12 L12 23 L1 12 Z');
            if (done) {
              path.setAttribute('fill','#FFD966');
              path.setAttribute('stroke','#FFD966');
              path.setAttribute('stroke-width','2');
            } else {
              path.setAttribute('fill','transparent');
              path.setAttribute('stroke','rgba(255,255,255,.25)');
              path.setAttribute('stroke-width','2');
            }
            diamond.appendChild(path);

            if (done) {
              var check = document.createElementNS('http://www.w3.org/2000/svg', 'path');
              check.setAttribute('d','M7 11.5 L11.5 16 L17.5 7');
              check.setAttribute('fill','none');
              check.setAttribute('stroke','#1a0b00');
              check.setAttribute('stroke-width','2.5');
              check.setAttribute('stroke-linecap','round');
              check.setAttribute('stroke-linejoin','round');
              check.style.transform = 'rotate(-45deg)';
              check.style.transformOrigin = 'center';
              diamond.appendChild(check);
            } else if (isNext) {
              var num = document.createElement('div');
              num.style.cssText = 'position:absolute;color:#FFD966;font-weight:900;font-size:11px';
              num.textContent = m;
              diamond.appendChild(num);
            }

            diamondWrap.appendChild(diamond);
            col.appendChild(diamondWrap);

            var label = document.createElement('div');
            label.style.cssText = 'font-size:12px;font-weight:800;color:' + (done ? '#FFD966' : 'var(--muted)') + ';margin-top:4px';
            label.textContent = m + 'ч';
            col.appendChild(label);

            var bonus = document.createElement('div');
            bonus.style.cssText = 'font-size:10px;color:var(--muted);margin-top:1px';
            bonus.textContent = '+10 F';
            col.appendChild(bonus);

            grid.appendChild(col);
          });
          sheet.appendChild(grid);

          var note = document.createElement('div');
          note.style.cssText = 'font-size:12px;color:var(--muted);margin-top:16px;line-height:1.4';
          note.textContent = 'За каждое веху времени на проекте на баланс автоматически начисляется +10 F.';
          sheet.appendChild(note);

          patchRenderDebug();
        } catch(e) {
          patchLog('Время на Flare: ошибка: ' + (e && e.message ? e.message : String(e)));
          patchRenderDebug();
        }
      };
    } catch(e) {
      patchLog('Время на Flare: ошибка инициализации: ' + (e && e.message ? e.message : String(e)));
    }
  })();

  // ===== Этап 4: Пиковый ELO =====
  (function() {
    try {
      var svgNS = 'http://www.w3.org/2000/svg';

      function patchRenderPeakEloGraph(sheet, items, error) {
        if (!sheet) return;
        var existing = sheet.querySelector('#patch-peak-elo-graph');
        if (existing) existing.remove();

        var h = sheet.children[0];
        if (h) {
          h.textContent = 'РЕКОРД СЕЗОНА';
          h.style.cssText = 'font-weight:800;font-size:14px;letter-spacing:.1em;color:var(--amber);margin-bottom:10px';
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
            errWrap.remove();
            window.__patch.patchPeakElo && window.__patch.patchPeakElo();
          });
          errWrap.appendChild(retryBtn);
          wrap.appendChild(errWrap);
          patchInfo.peakElo.status = 'error';
          patchInfo.peakElo.error = error;
          patchRenderDebug();
          return;
        }

        if (!items || items.length < 2) {
          var loading = document.createElement('div');
          loading.style.cssText = 'text-align:center;color:var(--muted);font-size:12px;padding:16px 0';
          loading.textContent = 'Загружаем историю…';
          wrap.appendChild(loading);
          patchInfo.peakElo.status = 'loading';
          patchRenderDebug();
          return;
        }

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
          patchInfo.peakElo.status = 'notenough';
          patchRenderDebug();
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

        var headerRow = document.createElement('div');
        headerRow.style.cssText = 'display:flex;align-items:center;gap:12px;margin-bottom:14px';

        var lvlCircle = document.createElement('div');
        lvlCircle.style.cssText = 'width:56px;height:56px;border-radius:50%;border:3px solid var(--red);display:flex;align-items:center;justify-content:center;color:#FFD966;font-weight:900;font-size:24px';
        lvlCircle.textContent = su.level || 10;
        headerRow.appendChild(lvlCircle);

        var info = document.createElement('div');
        info.style.cssText = 'flex:1';

        var peakText = document.createElement('div');
        peakText.style.cssText = 'font-size:40px;font-weight:900;color:#FFD966;line-height:1';
        peakText.textContent = peakElo;
        info.appendChild(peakText);

        var status = document.createElement('div');
        status.style.cssText = 'font-size:14px;color:' + (lost > 0 ? 'var(--red)' : 'var(--green)') + ';font-weight:800';
        status.textContent = (lost > 0 ? '▼ ' : '▲ ') + (lost > 0 ? lost + ' от пика' : 'на пике');
        info.appendChild(status);

        headerRow.appendChild(info);
        wrap.appendChild(headerRow);

        var chartWrap = document.createElement('div');
        chartWrap.style.cssText = 'position:relative;height:160px;width:100%;touch-action:pan-y;margin-bottom:12px';
        var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('width','100%');
        svg.setAttribute('height','140');
        svg.setAttribute('viewBox','0 0 100 100');
        svg.style.cssText = 'display:block;width:100%;height:140px';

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

        var scaleBar = document.createElement('div');
        scaleBar.style.cssText = 'display:flex;height:10px;border-radius:5px;overflow:hidden;background:rgba(255,255,255,.08);margin-bottom:6px';
        var scaleFill = document.createElement('div');
        scaleFill.style.cssText = 'flex:' + (matchesSincePeak / lastIndex * 100) + '%;height:100%;background:linear-gradient(90deg, var(--amber) 0%, var(--red) 100%)';
        scaleBar.appendChild(scaleFill);
        wrap.appendChild(scaleBar);

        var scaleLabels = document.createElement('div');
        scaleLabels.style.cssText = 'display:flex;justify-content:space-between;font-size:10px;color:var(--muted)';
        var today = document.createElement('div'); today.textContent = 'Сегодня ' + currentEloCalc;
        var peak = document.createElement('div'); peak.textContent = 'Пик ' + peakElo;
        scaleLabels.appendChild(today);
        scaleLabels.appendChild(peak);
        wrap.appendChild(scaleLabels);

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
        patchInfo.peakElo.status = 'done';
        patchInfo.peakElo.matches = items.length;
        patchInfo.peakElo.error = null;
        patchRenderDebug();
      }

      window.__patch.patchPeakElo = function patchPeakElo() {
        try {
          var sheet = patchFindSheetByTitle('Пиковый ELO');
          if (!sheet) return;
          patchInfo.peakElo.found = true;

          var su = state.user || {};

          if (typeof api !== 'function') {
            patchRenderPeakEloGraph(sheet, [], null);
            patchInfo.peakElo.status = 'noapi';
            patchInfo.peakElo.error = 'api не найден';
            patchRenderDebug();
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
            patchInfo.peakElo.status = status;
            patchInfo.peakElo.matches = items.length;
            patchInfo.peakElo.error = error;
            patchInfo.history.loaded = true;
            patchInfo.history.items = items.length;
            patchInfo.history.error = error;
            patchLog('Пиковый ELO: URL=/api/me/history status=' + status + ' матчей=' + items.length + (error ? ' ошибка=' + error : ''));
            patchRenderDebug();
          }).catch(function(e) {
            var msg = e && e.message ? e.message : String(e);
            patchRenderPeakEloGraph(sheet, [], msg);
            patchInfo.peakElo.error = msg;
            patchInfo.peakElo.status = null;
            patchInfo.history.loaded = true;
            patchInfo.history.items = 0;
            patchInfo.history.error = msg;
            patchLog('Пиковый ELO: ошибка загрузки истории: ' + msg);
            patchRenderDebug();
          });
        } catch(e) {
          patchLog('Пиковый ELO: исключение: ' + (e && e.message ? e.message : String(e)));
        }
      };

    } catch(e) {
      patchLog('Пиковый ELO: общая ошибка инициализации: ' + (e && e.message ? e.message : String(e)));
    }
  })();

  // ===== Этап 3: Пиковый K/D =====
  (function() {
    try {
      window.__patch.patchKdScale = function patchKdScale() {
        try {
          var sheet = patchFindSheetByTitle('Пиковый K/D');
          if (!sheet) return;
          patchInfo.peakKd.found = true;

          var h = sheet.children[0];
          if (h) {
            h.textContent = 'ПИКОВЫЙ К/Д';
            h.style.cssText = 'font-weight:800;font-size:14px;letter-spacing:.1em;color:var(--amber);margin-bottom:10px';
          }

          patchClearSheet(sheet);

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

          var bestRow = document.createElement('div');
          bestRow.style.cssText = 'font-size:12px;color:var(--muted);font-weight:800;margin-bottom:8px';
          bestRow.textContent = 'ЛУЧШИЙ РЕЗУЛЬТАТ';
          sheet.appendChild(bestRow);

          var kdBig = document.createElement('div');
          kdBig.style.cssText = 'font-size:48px;font-weight:900;color:var(--red);text-align:center;margin-bottom:8px';
          kdBig.textContent = kd > 0 ? kd.toFixed(2) : '—';
          sheet.appendChild(kdBig);

          var kdSmall = document.createElement('div');
          kdSmall.style.cssText = 'font-size:14px;color:var(--muted);text-align:center;margin-bottom:14px';
          kdSmall.textContent = kd > 0 ? kd.toFixed(2) : '—';
          sheet.appendChild(kdSmall);

          var idx = zones.findIndex(function(z) { return kd < parseFloat(z.label) + (zones.indexOf(z) === zones.length - 1 ? 1 : 0); });
          var zoneName = zoneLabels[Math.max(0, idx)] || zoneLabels[zoneLabels.length - 1];
          var zoneColor = zones[Math.max(0, idx)].color || '#E5484D';

          var statusBox = document.createElement('div');
          statusBox.style.cssText = 'background:rgba(229,72,77,.15);border:1px solid ' + zoneColor + ';border-radius:10px;padding:10px 14px;color:' + zoneColor + ';font-size:14px;font-weight:800;text-align:center';
          statusBox.textContent = zoneName;
          sheet.appendChild(statusBox);

          var bar = document.createElement('div');
          bar.style.cssText = 'display:flex;height:10px;border-radius:5px;overflow:hidden;background:rgba(255,255,255,.08);margin-top:14px;margin-bottom:6px';
          zones.forEach(function(z, i) {
            var seg = document.createElement('div');
            seg.style.cssText = 'flex:1;height:100%;background:' + z.color + ';transition:opacity .3s';
            if (kd < parseFloat(z.label) + (i === zones.length - 1 ? 1 : 0)) {
              seg.style.opacity = '0.25';
            }
            bar.appendChild(seg);
          });
          sheet.appendChild(bar);

          var labels = document.createElement('div');
          labels.style.cssText = 'display:flex;justify-content:space-between;font-size:10px;color:var(--muted)';
          zones.forEach(function(z) {
            var lbl = document.createElement('span');
            lbl.textContent = z.label;
            labels.appendChild(lbl);
          });
          sheet.appendChild(labels);

          var scaleNote = document.createElement('div');
          scaleNote.style.cssText = 'font-size:12px;color:var(--muted);margin-top:14px;line-height:1.4';
          scaleNote.textContent = 'Чем правее маркер, тем сильнее вы стремитесь. Шкала от 0.9 до 1.4 и выше.';
          sheet.appendChild(scaleNote);

          var matchRow = document.createElement('div');
          matchRow.style.cssText = 'margin-top:16px;display:flex;align-items:center;justify-content:space-between';
          var matchLabel = document.createElement('div');
          matchLabel.style.cssText = 'font-size:12px;color:var(--muted);font-weight:800';
          matchLabel.textContent = 'ПОСЛЕДНИЙ МАТЧ';
          matchRow.appendChild(matchLabel);
          var matchKd = document.createElement('div');
          matchKd.style.cssText = 'font-size:18px;font-weight:900;color:var(--text)';
          matchKd.textContent = 'K/D 2.50';
          matchRow.appendChild(matchKd);
          sheet.appendChild(matchRow);

          var matchStats = document.createElement('div');
          matchStats.style.cssText = 'display:flex;justify-content:space-between;margin-top:8px';

          var kills = document.createElement('div');
          kills.style.cssText = 'flex:1;text-align:center';
          var killsNum = document.createElement('div');
          killsNum.style.cssText = 'font-size:14px;font-weight:800;color:var(--green)';
          killsNum.textContent = '50 убийств';
          var killsLbl = document.createElement('div');
          killsLbl.style.cssText = 'font-size:10px;color:var(--muted)';
          killsLbl.textContent = '50 убийств';
          kills.appendChild(killsNum);
          kills.appendChild(killsLbl);

          var kdVal = document.createElement('div');
          kdVal.style.cssText = 'flex:1;text-align:center';
          var kdValNum = document.createElement('div');
          kdValNum.style.cssText = 'font-size:14px;font-weight:800;color:var(--text)';
          kdValNum.textContent = 'K/D 2.50';
          var kdValLbl = document.createElement('div');
          kdValLbl.style.cssText = 'font-size:10px;color:var(--muted)';
          kdValLbl.textContent = 'K/D';
          kdVal.appendChild(kdValNum);
          kdVal.appendChild(kdValLbl);

          var deaths = document.createElement('div');
          deaths.style.cssText = 'flex:1;text-align:center';
          var deathsNum = document.createElement('div');
          deathsNum.style.cssText = 'font-size:14px;font-weight:800;color:var(--red)';
          deathsNum.textContent = '20 смертей';
          var deathsLbl = document.createElement('div');
          deathsLbl.style.cssText = 'font-size:10px;color:var(--muted)';
          deathsLbl.textContent = '20 смертей';
          deaths.appendChild(deathsNum);
          deaths.appendChild(deathsLbl);

          matchStats.appendChild(kills);
          matchStats.appendChild(kdVal);
          matchStats.appendChild(deaths);
          sheet.appendChild(matchStats);

          patchInfo.peakKd.kd = kd;
          patchRenderDebug();
        } catch(e) {
          patchLog('Пиковый K/D: ошибка: ' + (e && e.message ? e.message : String(e)));
          patchRenderDebug();
        }
      };
    } catch(e) {
      patchLog('Пиковый K/D: общая ошибка инициализации: ' + (e && e.message ? e.message : String(e)));
    }
  })();

  // ===== Запуск =====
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

      var profileRoot = document.getElementById('screen-profile');
      if (profileRoot) {
        var obs = new MutationObserver(function(muts) { schedule(); });
        obs.observe(profileRoot, { childList: true, subtree: true });
      }
      if (!profileRoot) {
        var bodyObs = new MutationObserver(function(muts) {
          var pr = document.getElementById('screen-profile');
          if (pr) { schedule(); bodyObs.disconnect(); var profObs = new MutationObserver(function(m) { schedule(); }); profObs.observe(pr, { childList: true, subtree: true }); }
        });
        bodyObs.observe(document.documentElement, { childList: true, subtree: true });
      }
      var checkInterval = setInterval(function() {
        try { window.__patch.patchPeakElo && window.__patch.patchPeakElo(); } catch(e) {}
        try { window.__patch.patchTimeFlare && window.__patch.patchTimeFlare(); } catch(e) {}
        try { window.__patch.patchKdScale && window.__patch.patchKdScale(); } catch(e) {}
      }, 500);
      setTimeout(function() { clearInterval(checkInterval); }, 30000);
      schedule();
    } catch(e) {
      patchLog('Наблюдатель профиля: ошибка: ' + (e && e.message ? e.message : String(e)));
    }
  })();

  } catch(e) {}
})();
