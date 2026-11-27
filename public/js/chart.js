'use strict';

/**
 * Participation chart: an inline SVG built from the same-origin JSON endpoint.
 * No chart library and no external host — the only request is to
 * /api/squads/<id>/participation on this origin.
 *
 * Colours are hex on purpose: canvas/SVG tooling never sees oklch() strings.
 */

(function () {
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const BAR_COLOR = '#9884f3';
  const BAR_COLOR_PAST = '#5c4fa3';
  const AXIS_COLOR = '#2d2d34';
  const LABEL_COLOR = '#9d9da6';

  function el(name, attrs) {
    const node = document.createElementNS(SVG_NS, name);
    Object.keys(attrs).forEach(function (key) {
      node.setAttribute(key, String(attrs[key]));
    });
    return node;
  }

  function renderEmpty(container, message) {
    container.textContent = '';
    const p = document.createElement('p');
    p.className = 'chart-empty';
    p.textContent = message;
    container.appendChild(p);
  }

  function render(data, container) {
    if (!data.hasData) {
      renderEmpty(container, 'No standups yet — the first bar appears once the squad answers.');
      return;
    }

    const weeks = data.weeks;
    const width = Math.max(container.clientWidth || 420, 280);
    const height = 220;
    const padding = { top: 18, right: 8, bottom: 46, left: 34 };
    const plotWidth = width - padding.left - padding.right;
    const plotHeight = height - padding.top - padding.bottom;
    const slot = plotWidth / weeks.length;
    const barWidth = Math.min(56, slot * 0.56);

    container.textContent = '';

    const svg = el('svg', {
      viewBox: '0 0 ' + width + ' ' + height,
      width: '100%',
      height: height,
      role: 'img',
      'aria-label': 'Weekly participation rate for the last four weeks',
      class: 'chart-svg',
    });

    // Y axis gridlines + percentage labels.
    [0, 25, 50, 75, 100].forEach(function (tick) {
      const y = padding.top + plotHeight - (tick / 100) * plotHeight;
      svg.appendChild(
        el('line', {
          x1: padding.left,
          y1: y,
          x2: width - padding.right,
          y2: y,
          stroke: AXIS_COLOR,
          'stroke-width': 1,
        })
      );
      const label = el('text', {
        x: padding.left - 8,
        y: y + 4,
        'text-anchor': 'end',
        fill: LABEL_COLOR,
        'font-size': 11,
        'font-family': 'inherit',
      });
      label.textContent = tick + '%';
      svg.appendChild(label);
    });

    const tooltip = document.createElement('p');
    tooltip.className = 'chart-tooltip';
    tooltip.setAttribute('role', 'status');
    tooltip.hidden = true;

    weeks.forEach(function (week, index) {
      const barHeight = Math.max((week.rate / 100) * plotHeight, week.rate > 0 ? 3 : 0);
      const x = padding.left + slot * index + (slot - barWidth) / 2;
      const y = padding.top + plotHeight - barHeight;
      const isCurrent = index === weeks.length - 1;

      const group = el('g', {
        tabindex: 0,
        role: 'img',
        'aria-label': week.label + ': ' + week.rate + '% (' + week.submissions + '/' + week.opportunities + ')',
      });

      const tip = week.label + ': ' + week.rate + '% (' + week.submissions + '/' + week.opportunities + ')';
      const title = el('title', {});
      title.textContent = tip;
      group.appendChild(title);

      if (barHeight > 0) {
        group.appendChild(
          el('rect', {
            x: x,
            y: y,
            width: barWidth,
            height: barHeight,
            rx: 2,
            fill: isCurrent ? BAR_COLOR : BAR_COLOR_PAST,
            class: 'chart-bar',
          })
        );
      } else {
        group.appendChild(
          el('rect', {
            x: x,
            y: padding.top + plotHeight - 3,
            width: barWidth,
            height: 3,
            fill: AXIS_COLOR,
          })
        );
      }

      const value = el('text', {
        x: x + barWidth / 2,
        y: Math.max(y - 6, 12),
        'text-anchor': 'middle',
        fill: LABEL_COLOR,
        'font-size': 12,
        'font-family': 'inherit',
      });
      value.textContent = week.rate + '%';
      group.appendChild(value);

      const weekLabel = el('text', {
        x: padding.left + slot * index + slot / 2,
        y: height - 24,
        'text-anchor': 'middle',
        fill: LABEL_COLOR,
        'font-size': 11,
        'font-family': 'inherit',
      });
      weekLabel.textContent = week.shortLabel;
      group.appendChild(weekLabel);

      const caption = el('text', {
        x: padding.left + slot * index + slot / 2,
        y: height - 10,
        'text-anchor': 'middle',
        fill: LABEL_COLOR,
        'font-size': 10,
        'font-family': 'inherit',
      });
      caption.textContent = isCurrent ? 'this week' : index === weeks.length - 2 ? 'last week' : '';
      group.appendChild(caption);

      const showTip = function () {
        tooltip.textContent = tip;
        tooltip.hidden = false;
      };
      const hideTip = function () {
        tooltip.hidden = true;
      };
      group.addEventListener('mouseenter', showTip);
      group.addEventListener('focus', showTip);
      group.addEventListener('mouseleave', hideTip);
      group.addEventListener('blur', hideTip);

      svg.appendChild(group);
    });

    // Baseline.
    svg.appendChild(
      el('line', {
        x1: padding.left,
        y1: padding.top + plotHeight,
        x2: width - padding.right,
        y2: padding.top + plotHeight,
        stroke: AXIS_COLOR,
        'stroke-width': 1,
      })
    );

    container.appendChild(svg);
    container.appendChild(tooltip);
  }

  function init() {
    const container = document.getElementById('participation-chart');
    if (!container) return;
    const endpoint = container.getAttribute('data-endpoint');
    if (!endpoint) return;

    fetch(endpoint, { credentials: 'same-origin', headers: { Accept: 'application/json' } })
      .then(function (response) {
        if (!response.ok) throw new Error('Participation request failed with ' + response.status);
        return response.json();
      })
      .then(function (data) {
        render(data, container);
      })
      .catch(function (error) {
        // A failed chart never blanks the page: the dashboard's table stays.
        console.warn('[huddlecast] participation chart unavailable:', error.message);
        renderEmpty(container, 'Participation unavailable — the weekly table below still shows the numbers.');
      });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
