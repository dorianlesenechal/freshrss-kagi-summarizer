(function () {
  'use strict';

  // statusType: 0 = idle, 1 = loading, 2 = error
  function setKagiState(container, statusType, statusMsg, summaryText) {
    var kstatus = container.querySelector('.kagi-status');
    var content = container.querySelector('.kagi-content');

    container.classList.toggle('kagi-loading', statusType === 1);

    if (statusType === 0) {
      kstatus.textContent = '';
      kstatus.classList.remove('alert-warn', 'alert-error');
      kstatus.classList.add('hidden');
    } else {
      kstatus.textContent = statusMsg;
      kstatus.classList.toggle('alert-warn', statusType === 1);
      kstatus.classList.toggle('alert-error', statusType === 2);
      kstatus.classList.remove('hidden');
    }

    if (summaryText) {
      renderSummary(content, summaryText);
      content.classList.remove('hidden');
    } else {
      content.textContent = '';
      content.classList.add('hidden');
    }
  }

  // Builds paragraphs and lists with DOM methods only, so the summary is never parsed as HTML.
  function renderSummary(content, text) {
    var list = null;
    content.textContent = '';

    String(text).split(/\r?\n/).forEach(function (raw) {
      var line = raw.trim();
      if (line === '') {
        list = null;
        return;
      }

      var item = line.match(/^([-*\u2022]|\d+[.)])\s+(.*)$/);
      if (item) {
        var tag = /^\d/.test(item[1]) ? 'ol' : 'ul';
        if (!list || list.tagName.toLowerCase() !== tag) {
          list = document.createElement(tag);
          content.appendChild(list);
        }
        var li = document.createElement('li');
        li.textContent = item[2];
        list.appendChild(li);
      } else {
        list = null;
        var p = document.createElement('p');
        p.textContent = line;
        content.appendChild(p);
      }
    });
  }

  // Network failure or HTTP error: let FreshRSS handle it (403 reloads), then show the error.
  function transportError(container, httpStatus) {
    if (typeof badAjax === 'function') {
      badAjax(httpStatus === 403);
    }
    setKagiState(container, 2, kagi_strings.error, null);
  }

  function summarizeButtonClick(button) {
    var container = button.closest('.kagi-summary');
    if (!container || container.classList.contains('kagi-loading')) {
      return;
    }

    setKagiState(container, 1, kagi_strings.loading_summary, null);

    var request = new XMLHttpRequest();
    request.open('POST', button.href, true);
    request.responseType = 'json';

    request.onload = function () {
      var xresp = request.response;
      if (request.status !== 200 || !xresp) {
        return transportError(container, request.status);
      }
      if (xresp.status !== 200 || !xresp.response || !xresp.response.output_text) {
        // The server replied, but without a usable summary (for example a Kagi error).
        return setKagiState(container, 2, kagi_strings.error, null);
      }
      if (xresp.response.error) {
        setKagiState(container, 2, xresp.response.output_text, null);
      } else {
        setKagiState(container, 0, null, xresp.response.output_text);
      }
    };

    request.onerror = function () {
      transportError(container, request.status);
    };

    request.setRequestHeader('Content-Type', 'application/json');
    request.send(JSON.stringify({
      ajax: true,
      _csrf: typeof context !== 'undefined' ? context.csrf : ''
    }));
  }

  document.addEventListener('click', function (e) {
    var target = e.target;
    var button = target && target.closest ? target.closest('.kagi-summary .kagi-actions a.btn') : null;
    if (!button) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    if (button.href) {
      summarizeButtonClick(button);
    }
  }, true);
})();
