/* 게시판 조회수: Cloudflare Worker(aik-board-views)에 숫자를 저장하고 목록·본문에 표시한다.
   같은 브라우저에서 같은 글은 하루 한 번만 센다. 서버가 응답하지 않으면 원래 적힌 숫자를 그대로 둔다. */
(function () {
  var API = "https://aik-board-views.aik-cms-auth.workers.dev";
  var LINK = /index__id-(notice|news)_no-(\d+)\.html/;
  var fmt = function (n) { return String(n); };

  function rows() {
    var out = [];
    var links = document.querySelectorAll('a[href*="index__id-notice_no-"], a[href*="index__id-news_no-"]');
    for (var i = 0; i < links.length; i++) {
      var m = links[i].getAttribute("href").match(LINK);
      var tr = links[i].closest && links[i].closest("tr");
      if (!m || !tr) continue;
      var tds = tr.querySelectorAll(":scope > td");
      if (tds.length < 4) continue;
      out.push({ board: m[1], no: m[2], cell: tds[tds.length - 2] });
    }
    return out;
  }

  function fill(board, counts) {
    var list = rows();
    for (var i = 0; i < list.length; i++) {
      var r = list[i];
      if (r.board !== board) continue;
      if (counts[r.no] != null) r.cell.textContent = fmt(counts[r.no]);
      else if (r.cell.textContent.trim() === "-") r.cell.textContent = "0";
    }
  }

  function showOnDetail(n) {
    var fonts = document.querySelectorAll("font.view_text");
    var views = null, date = null;
    for (var i = 0; i < fonts.length; i++) {
      var t = fonts[i].textContent.replace(/\s/g, "");
      if (t === "조회:") views = fonts[i];
      if (t === "등록일:") date = fonts[i];
    }
    if (views) {
      var node = views.nextSibling;
      if (node && node.nodeType === 3) node.nodeValue = " " + fmt(n) + " ";
    } else if (date) {
      var f = document.createElement("font");
      f.className = "view_text";
      f.textContent = "조회:";
      date.parentNode.insertBefore(f, date);
      date.parentNode.insertBefore(document.createTextNode(" " + fmt(n) + " "), date);
    }
  }

  function get(url, cb) {
    if (!window.fetch) return;
    fetch(url).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) { if (d) cb(d); })["catch"](function () {});
  }

  function run() {
    var boards = {};
    var list = rows();
    for (var i = 0; i < list.length; i++) boards[list[i].board] = 1;

    var here = location.pathname.match(LINK);
    var mine = null;
    if (here) {
      var key = "aikv:" + here[1] + ":" + here[2];
      var today = new Date().toISOString().slice(0, 10);
      var seen = null;
      try { seen = localStorage.getItem(key); } catch (e) {}
      if (seen !== today && window.fetch) {
        fetch(API + "/hit?board=" + here[1] + "&no=" + here[2], { method: "POST" })
          .then(function (r) { return r.ok ? r.json() : null; })
          .then(function (d) {
            if (!d) return;
            try { localStorage.setItem(key, today); } catch (e) {}
            mine = d.n;
            showOnDetail(d.n);
            var c = {}; c[here[2]] = d.n; fill(here[1], c);
          })["catch"](function () {});
      }
    }

    Object.keys(boards).forEach(function (b) {
      get(API + "/counts?board=" + b, function (counts) {
        if (here && here[1] === b) {
          if (mine != null) counts[here[2]] = Math.max(mine, counts[here[2]] || 0);
          if (counts[here[2]] != null) showOnDetail(counts[here[2]]);
        }
        fill(b, counts);
      });
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run);
  else run();
})();
