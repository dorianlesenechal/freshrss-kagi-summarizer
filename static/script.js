(function () {
  'use strict';

  var DROP_TAGS = ['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'SVG', 'TEMPLATE', 'NOSCRIPT'];
  var HEADING_TAGS = ['H1', 'H2', 'H3', 'H4', 'H5', 'H6'];
  var BOLD_TAGS = ['B', 'STRONG'];
  var EMPHASIS_TAGS = ['EM', 'I'];
  var BOLD_STYLE = /font-weight\s*:\s*(bold|bolder|[6-9]00)/i;
  var TITLE_CLASS = /(^|[\s_-])(title|heading|header)($|[\s_-])/i;

  // Light or dark theme, from the text colour of the page. Set once on <html>,
  // so summaries added later also get the right button colours.
  function applyTheme() {
    var probe = document.querySelector('.kagi-summary') || document.body;
    var match = /rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(getComputedStyle(probe).color);
    var dark = false;
    if (match) {
      var luminance = 0.2126 * parseFloat(match[1]) + 0.7152 * parseFloat(match[2]) + 0.0722 * parseFloat(match[3]);
      dark = luminance > 128;
    }
    document.documentElement.classList.toggle('kagi-dark', dark);
  }

  // Turns Markdown bold (**x**, __x__) and italics (*x*) in plain text into nodes.
  function inlineNodes(text) {
    var out = [];
    var re = /\*\*([^*\n]+)\*\*|__([^_\n]+)__|\*([^*\s][^*\n]*)\*/g;
    var last = 0;
    var m;

    while ((m = re.exec(text)) !== null) {
      if (m.index > last) {
        out.push(document.createTextNode(text.slice(last, m.index)));
      }
      var el = document.createElement(m[3] !== undefined ? 'em' : 'strong');
      el.textContent = m[1] || m[2] || m[3];
      out.push(el);
      last = re.lastIndex;
    }
    if (last < text.length) {
      out.push(document.createTextNode(text.slice(last)));
    }
    return out;
  }

  // Returns new nodes built from text and a small set of tags. Attributes and links are never copied.
  function cleanNode(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      return inlineNodes(node.nodeValue);
    }
    if (node.nodeType !== Node.ELEMENT_NODE) {
      return [];
    }

    var tag = node.nodeName.toUpperCase();
    if (DROP_TAGS.indexOf(tag) !== -1) {
      return [];
    }
    if (tag === 'BR') {
      return [document.createElement('br')];
    }

    var children = cleanChildren(node);
    var style = node.getAttribute('style') || '';
    var cls = node.getAttribute('class') || '';
    var out;

    if (HEADING_TAGS.indexOf(tag) !== -1) {
      out = document.createElement('p');
      out.className = 'kagi-title';
    } else if (tag === 'P') {
      out = document.createElement('p');
    } else if (tag === 'LI') {
      out = document.createElement('li');
    } else if (tag === 'UL' || tag === 'OL') {
      out = document.createElement(tag.toLowerCase());
    } else if (BOLD_TAGS.indexOf(tag) !== -1 || BOLD_STYLE.test(style) || TITLE_CLASS.test(cls)) {
      // Bold in any form (<b>, <strong>, a bold inline style, or a title class) becomes <strong>.
      out = document.createElement('strong');
    } else if (EMPHASIS_TAGS.indexOf(tag) !== -1) {
      out = document.createElement('em');
    } else {
      // Any other tag (div, span, a, font...): keep its content, drop the tag itself.
      return children;
    }

    children.forEach(function (child) {
      out.appendChild(child);
    });
    if (out.tagName === 'P' && out.textContent.trim() === '') {
      return [];
    }
    return [out];
  }

  function cleanChildren(node) {
    var out = [];
    Array.prototype.forEach.call(node.childNodes, function (child) {
      out = out.concat(cleanNode(child));
    });
    return out;
  }

  // Renders HTML as blocks. Loose text and inline tags are grouped into paragraphs.
  function renderHtml(content, html) {
    var doc = new DOMParser().parseFromString(html, 'text/html');
    var nodes = cleanChildren(doc.body);
    var para = null;

    content.textContent = '';
    nodes.forEach(function (node) {
      var isBlock = node.nodeType === Node.ELEMENT_NODE &&
        (node.nodeName === 'P' || node.nodeName === 'UL' || node.nodeName === 'OL');
      if (isBlock) {
        para = null;
        content.appendChild(node);
        return;
      }
      if (!para) {
        if (node.nodeType === Node.TEXT_NODE && node.nodeValue.trim() === '') {
          return;
        }
        para = document.createElement('p');
        content.appendChild(para);
      }
      para.appendChild(node);
    });
  }

  function appendBlock(parent, tag, text, className) {
    var el = document.createElement(tag);
    if (className) {
      el.className = className;
    }
    inlineNodes(text).forEach(function (node) {
      el.appendChild(node);
    });
    parent.appendChild(el);
    return el;
  }

  // Plain text (Markdown or no markup): "# " lines are titles, "- " or "1. " lines are lists,
  // and other lines are paragraphs.
  function renderPlain(content, text) {
    var list = null;
    content.textContent = '';

    String(text).split(/\r?\n/).forEach(function (raw) {
      var line = raw.trim();
      if (line === '') {
        list = null;
        return;
      }

      var heading = line.match(/^#{1,6}\s+(.*)$/);
      if (heading) {
        list = null;
        appendBlock(content, 'p', heading[1], 'kagi-title');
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
        inlineNodes(item[2]).forEach(function (node) {
          li.appendChild(node);
        });
        list.appendChild(li);
      } else {
        list = null;
        appendBlock(content, 'p', line, null);
      }
    });
  }

  // If the summary has no title markup, a short first line without end punctuation is the title.
  function markTitle(content) {
    var first = content.firstElementChild;
    if (!first || first.tagName !== 'P' || first.classList.contains('kagi-title')) {
      return;
    }
    var text = first.textContent.trim();
    if (text === '' || text.length > 100 || /[.!?;,]$/.test(text)) {
      return;
    }
    first.classList.add('kagi-title');
  }

  function renderSummary(content, text) {
    var value = String(text);
    if (/<\/?[a-z][^>]*>/i.test(value)) {
      renderHtml(content, value);
    } else {
      renderPlain(content, value);
    }
    markTitle(content);
  }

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

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', applyTheme);
  } else {
    applyTheme();
  }
})();
