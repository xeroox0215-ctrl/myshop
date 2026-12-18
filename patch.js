/* ============================================================
   Flare Faceit — Patch JS (этапы 3-4)
   Весь код в try/catch, не ломает существующий код.
   ============================================================ */

(function() {
  try {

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
      // экраны матча перерисовываются — повторяем Optimization
      setInterval(patchOptimizeImages, 1500);
    } catch(e) {}
  })();

  // ===== Этап 4: блок «Пиковый ELO» с графиком в профиль =====
  (function() {
    try {
      var PEAK_ELO_ADDED = false;

      function patchAddPeakELOBlock(root) {
        if (!root || document.getElementById('patch-peak-elo-wrap')) return;
        PEAK_ELO_ADDED = true;

        // Создаём обёртку для блока пикового ELO
        var wrap = document.createElement('div');
        wrap.id = 'patch-peak-elo-wrap';
        wrap.style.cssText = 'margin:12px 0;display:flex;flex-direction:column;gap:10px';

        var title = document.createElement('div');
        title.style.cssText = 'font-weight:800;font-size:15px;color:var(--text);display:flex;align-items:center;gap:8px';
        title.innerHTML = icon('trophy', 18) + 'Пиковый ELO';
        wrap.appendChild(title);

        var box = document.createElement('div');
        box.style.cssText = 'background:rgba(10,9,12,.55);border:1px solid var(--glass-border);border-radius:12px;overflow:hidden;clip-path:polygon(0 0, calc(100% - 12px) 0, 100% 12px, 100% 100%, 0 100%)';
        box.style.display = 'flex';
        box.style.flexDirection = 'column';
        box.style.gap = '10px';
        box.style.padding = '14px';

        var empty = document.createElement('div');
        empty.style.cssText = 'text-align:center;color:var(--muted);font-size:13px;padding:24px 0';
        empty.textContent = 'Загрузка истории матчей…';
        box.appendChild(empty);
        wrap.appendChild(box);

        // Вставляем после карточки профиля (после первого .glass в screen-profile)
        var glassCards = root.querySelectorAll('.glass');
        var insertAfter = glassCards.length > 0 ? glassCards[0] : root;
        insertAfter.parentNode.insertBefore(wrap, insertAfter.nextSibling);

        patchFetchPeakData(box);
      }

      function patchFetchPeakData(container) {
        try {
          if (typeof api !== 'function') {
            container.innerHTML = '<div style="text-align:center;color:var(--muted);font-size:13px;padding:24px 0">API недоступен</div>';
            return;
          }
          api('GET', '/api/me/history', null).then(function(res) {
            var items = [];
            if (res && res.status === 200 && res.body && res.body.ok) {
              items = res.body.items || [];
            }
            patchRenderPeakELO(container, items);
          }).catch(function() {
            container.innerHTML = '<div style="text-align:center;color:var(--muted);font-size:13px;padding:24px 0">Ошибка загрузки истории</div>';
          });
        } catch(e) {
          container.innerHTML = '<div style="text-align:center;color:var(--muted);font-size:13px;padding:24px 0">Ошибка загрузки истории</div>';
        }
      }

      function patchRenderPeakELO(container, items) {
        container.innerHTML = '';

        if (!items || items.length < 2) {
          container.innerHTML = '<div style="text-align:center;color:var(--muted);font-size:13px;padding:24px 0">Недостаточно матчей для графика</div>';
          return;
        }

        // Подготовка данных: по возрастанию даты
        var pts = items.map(function(m) {
          return {
            date: m.finished_at ? new Date(m.finished_at * 1000) : new Date(),
            map: m.map || '—',
            eloDelta: m.elo_delta || 0,
            eloAfter: m.elo_after != null ? m.elo_after : null
          };
        }).filter(function(p) { return p.eloAfter != null; }).sort(function(a, b) { return a.date - b.date; });

        if (pts.length < 2) {
          container.innerHTML = '<div style="text-align:center;color:var(--muted);font-size:13px;padding:24px 0">Недостаточно матчей для графика</div>';
          return;
        }

        // Расчёты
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

        // Заголовок с пиком
        var peakLine = document.createElement('div');
        peakLine.style.cssText = 'display:flex;justify-content:space-between;align-items:center;margin-bottom:8px';
        var peakText = document.createElement('div');
        peakText.style.cssText = 'font-family:var(--font-num);font-weight:900;font-size:20px;color:var(--amber)';
        peakText.textContent = 'Пик: ' + peakElo;
        var statusText = document.createElement('div');
        statusText.style.cssText = 'font-family:var(--font-num);font-weight:900;font-size:16px';
        if (lost > 0) {
          statusText.textContent = '▼ ' + lost + ' от пика';
          statusText.style.color = 'var(--red)';
        } else {
          statusText.textContent = '▲ на пике';
          statusText.style.color = 'var(--green)';
        }
        peakLine.appendChild(peakText);
        peakLine.appendChild(statusText);
        container.appendChild(peakLine);

        // SVG график
        var chartWrap = document.createElement('div');
        chartWrap.style.cssText = 'position:relative;height:140px;width:100%;margin-bottom:10px';
        var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('width', '100%');
        svg.setAttribute('height', '120');
        svg.setAttribute('viewBox', '0 0 100 100');
        svg.style.cssText = 'display:block;width:100%;height:120px';

        var minELO = peakElo - 200;
        var maxELO = peakElo;
        var range = maxELO - minELO || 100;

        function yFor(elo) {
          return 100 - ((elo - minELO) / range) * 80;
        }

        // Область после пика с красной подсветкой 7%
        if (peakIndex < lastIndex) {
          var area = document.createElementNS('http://www.w3.org/2000/svg', 'path');
          var d = '';
          var afterPts = pts.slice(peakIndex);
          d += 'M ' + (peakIndex / lastIndex) * 100 + ' 100 L ';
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
        line.setAttribute('stroke', idxBeforePeak(peakIndex) ? 'var(--amber)' : 'var(--red)');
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

          // Подсказка при нажатии
          circle.addEventListener('click', function() {
            var pi = +this.getAttribute('data-idx');
            var p = pts[pi];
            var deltaStr = p.eloDelta > 0 ? '+' + p.eloDelta : (p.eloDelta < 0 ? String(p.eloDelta) : '±0');
            var deltaColor = p.eloDelta > 0 ? 'var(--green)' : (p.eloDelta < 0 ? 'var(--red)' : 'var(--muted)');
            var dStr = p.date ? p.date.toLocaleDateString('ru-RU') : '';
            var tip = document.createElement('div');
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
          });
          svg.appendChild(circle);
        });

        // Пик — белая точка и подпись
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
        container.appendChild(chartWrap);

        // Полоска шкалы под графиком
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
        container.appendChild(barWrap);

        // Строка о начале падения
        var lossNote = document.createElement('div');
        lossNote.style.cssText = 'font-size:12px;color:var(--text);margin-top:6px;line-height:1.4';
        if (firstLossIndex != null) {
          var fl = pts[firstLossIndex];
          var dStr = fl.date ? fl.date.toLocaleDateString('ru-RU') : '';
          var deltaStr = fl.eloDelta < 0 ? String(fl.eloDelta) : '±0';
          lossNote.textContent = 'Падение началось ' + dStr + ' · ' + fl.map + ' · ' + deltaStr + ' ELO. С пика потеряно ' + lost + ' ELO за ' + matchesSincePeak + ' матчей';
          lossNote.style.cursor = 'pointer';
          lossNote.addEventListener('click', function() {
            // Выделение точки firstLossIndex
            var circles = svg.querySelectorAll('circle');
            if (circles[firstLossIndex]) circles[firstLossIndex].click();
          });
        } else {
          lossNote.textContent = 'Вы на пике: ELO ещё не падал';
          lossNote.style.color = 'var(--green)';
        }
        container.appendChild(lossNote);
      }

      function idxBeforePeak(peakIndex) {
        return peakIndex > 0;
      }

      // Наблюдаем за профилем — когда отрисовывается, добавляем блок
      (function() {
        try {
          var profileRoot = document.getElementById('screen-profile');
          if (!profileRoot) return;
          var obs = new MutationObserver(function(muts) {
            if (!document.getElementById('patch-peak-elo-wrap')) {
              patchAddPeakELOBlock(profileRoot);
            }
          });
          obs.observe(profileRoot, { childList: true, subtree: true });
          // Также пробуем сразу
          patchAddPeakELOBlock(profileRoot);
        } catch(e) {}
      })();

    } catch(e) {}
  })();

  } catch(e) {}
})();
