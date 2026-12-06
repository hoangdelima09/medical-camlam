(function () {
  'use strict';

  // ---------- tiện ích ----------
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text; // luôn dùng textContent, không dùng innerHTML
    return n;
  }
  function shuffle(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function norm(s) {
    return String(s).toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  // ---------- chuyển tab ----------
  var tabs = { chat: document.getElementById('tab-chat'), play: document.getElementById('tab-play'), know: document.getElementById('tab-know') };
  var tabBtns = document.querySelectorAll('.tabs button');
  function showTab(name) {
    Object.keys(tabs).forEach(function (k) { tabs[k].hidden = k !== name; });
    tabBtns.forEach(function (b) {
      var on = b.getAttribute('data-tab') === name;
      b.classList.toggle('on', on);
      if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    if (name === 'play') renderGameMenu();
  }
  tabBtns.forEach(function (b) { b.addEventListener('click', function () { showTab(b.getAttribute('data-tab')); }); });

  document.getElementById('fontBtn').addEventListener('click', function () {
    document.body.classList.toggle('big');
  });

  // ---------- chat ----------
  var log = document.getElementById('log');
  var chips = document.getElementById('chips');
  var form = document.getElementById('form');
  var input = document.getElementById('input');
  var sendBtn = document.getElementById('send');
  var history = []; // chỉ giữ trong bộ nhớ trang, không lưu ở đâu cả
  var busy = false;

  var STARTERS = [
    'Em vừa chơi đá bóng xong, tay không thấy bẩn thì có cần rửa xà phòng không?',
    'Làm sao để không bị lây cúm từ bạn cùng bàn?',
    'Rửa tay 6 bước gồm những bước nào?',
    'Khi nào cần rửa tay ở trường?'
  ];

  function addMsg(text, who) {
    var m = el('div', 'msg ' + who, text);
    log.appendChild(m);
    log.scrollTop = log.scrollHeight;
    return m;
  }

  // tìm câu trả lời gần nhất trong 15 câu hỏi thường gặp (dùng khi AI không dùng được)
  function localAnswer(q) {
    var faq = window.MEDI_FAQ || [];
    var qt = norm(q).split(' ').filter(function (w) { return w.length > 2; });
    if (!qt.length) return null;
    var best = null, bestScore = 0;
    faq.forEach(function (f) {
      var ft = norm(f.q).split(' ').filter(function (w) { return w.length > 2; });
      var hit = qt.filter(function (w) { return ft.indexOf(w) >= 0; }).length;
      var score = hit / Math.max(qt.length, ft.length);
      if (score > bestScore) { bestScore = score; best = f; }
    });
    return bestScore >= 0.45 ? best.a : null;
  }

  function setBusy(v) {
    busy = v;
    sendBtn.disabled = v;
    input.disabled = v;
  }

  function offlineReply(q) {
    var a = localAnswer(q);
    if (a) return a;
    return 'Medi đang bận một chút nên chưa trả lời được câu này. Bạn thử chọn câu hỏi gợi ý bên dưới, ' +
      'xem mục 📖 Kiến thức, hoặc hỏi cô y tế nhé.';
  }

  async function ask(q) {
    q = q.trim();
    if (!q || busy) return;
    chips.hidden = true;
    addMsg(q, 'me');
    history.push({ role: 'user', text: q });
    setBusy(true);
    var wait = addMsg('Medi đang trả lời…', 'bot');
    var reply = null;
    try {
      var ctl = new AbortController();
      var timer = setTimeout(function () { ctl.abort(); }, 20000);
      var res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ messages: history.slice(-6) }),
        signal: ctl.signal
      });
      clearTimeout(timer);
      if (res.ok) {
        var data = await res.json();
        if (data && typeof data.reply === 'string') reply = data.reply;
      }
    } catch (e) { /* rơi xuống phương án dự phòng */ }
    var failed = reply == null;
    if (failed) { reply = offlineReply(q); chips.hidden = false; }
    wait.textContent = reply;
    history.push({ role: 'assistant', text: reply });
    log.scrollTop = log.scrollHeight;
    setBusy(false);
    input.focus();
  }

  function renderChips() {
    chips.textContent = '';
    STARTERS.forEach(function (s) {
      var b = el('button', 'chip', s);
      b.type = 'button';
      b.addEventListener('click', function () { ask(s); });
      chips.appendChild(b);
    });
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var q = input.value;
    input.value = '';
    ask(q);
  });

  addMsg('Xin chào! Mình là Medi 💧 – trợ lý sức khỏe của trường. Bạn có thể hỏi mình về cách rửa tay và cách phòng bệnh cúm mùa, tiêu chảy, tay chân miệng, đau mắt đỏ, COVID-19 nhé.', 'bot');
  renderChips();

  // ---------- trò chơi ----------
  var play = tabs.play;
  var MEDALS = ['Mầm xanh sức khỏe 🌱', 'Dũng sĩ diệt khuẩn 🛡️', 'Chiến binh bàn tay sạch 🏅', 'Đại sứ sức khỏe học đường 🌟'];

  function clearPlay() { play.textContent = ''; }

  function renderGameMenu() {
    clearPlay();
    var box = el('div', 'pad');
    box.appendChild(el('h2', null, 'Chơi mà học'));
    window.MEDI_GAMES.forEach(function (g) {
      var c = el('button', 'card');
      c.type = 'button';
      c.appendChild(el('strong', null, g.title));
      c.appendChild(el('small', null, g.blurb + ' (' + g.questions.length + ' câu)'));
      c.addEventListener('click', function () { startGame(g); });
      box.appendChild(c);
    });
    box.appendChild(el('p', 'q-meta', 'Điểm chỉ để vui, không lưu lại.'));
    play.appendChild(box);
  }

  function startGame(g) {
    var qs = shuffle(g.questions);
    var i = 0, score = 0;

    function build(q) {
      if (g.id === 'steps') {
        var nums = [1, 2, 3, 4, 5, 6].filter(function (n) { return n !== q.answer; });
        var opts = shuffle(shuffle(nums).slice(0, 2).concat([q.answer]));
        return { opts: opts.map(function (n) { return 'Bước ' + n; }), correct: opts.indexOf(q.answer) };
      }
      var order = shuffle(q.options.map(function (_, k) { return k; }));
      return { opts: order.map(function (k) { return q.options[k]; }), correct: order.indexOf(q.answer) };
    }

    function showQ() {
      clearPlay();
      var q = qs[i], b = build(q);
      var box = el('div', 'pad');
      var meta = el('div', 'q-meta');
      meta.appendChild(el('span', null, g.title));
      meta.appendChild(el('span', null, 'Câu ' + (i + 1) + '/' + qs.length + ' · Điểm ' + score));
      box.appendChild(meta);
      box.appendChild(el('div', 'q-clue', q.clue));
      box.appendChild(el('div', 'q-text', q.text));
      var btns = [];
      var done = false;
      b.opts.forEach(function (label, k) {
        var o = el('button', 'opt', label);
        o.type = 'button';
        o.addEventListener('click', function () {
          if (done) return;
          done = true;
          var ok = k === b.correct;
          if (ok) score++;
          btns.forEach(function (x, n) {
            x.disabled = true;
            if (n === b.correct) x.classList.add('right');
          });
          if (!ok) o.classList.add('wrong');
          var ex = el('div', 'explain', (ok ? 'Chính xác! ' : 'Chưa đúng. ') + q.explain);
          box.appendChild(ex);
          var next = el('button', 'primary', i + 1 < qs.length ? 'Câu tiếp theo' : 'Xem kết quả');
          next.type = 'button';
          next.addEventListener('click', function () { i++; if (i < qs.length) showQ(); else showResult(); });
          box.appendChild(next);
          next.focus();
        });
        btns.push(o);
        box.appendChild(o);
      });
      play.appendChild(box);
    }

    function showResult() {
      clearPlay();
      var box = el('div', 'pad');
      var ratio = score / qs.length;
      var medal = MEDALS[ratio >= 0.9 ? 3 : ratio >= 0.7 ? 2 : ratio >= 0.4 ? 1 : 0];
      box.appendChild(el('h2', null, 'Kết quả'));
      box.appendChild(el('div', 'score', score + '/' + qs.length));
      box.appendChild(el('p', null, 'Danh hiệu của bạn: ' + medal));
      box.appendChild(el('p', null, ratio >= 0.7
        ? 'Giỏi lắm! Hãy nhớ rửa tay đủ 6 bước, ít nhất 30 giây, nhất là trước khi ăn và sau khi đi vệ sinh.'
        : 'Cố lên nhé! Xem lại mục 📖 Kiến thức hoặc hỏi Medi để nhớ rõ hơn, rồi chơi lại.'));
      var again = el('button', 'ghost', 'Chơi lại');
      again.type = 'button';
      again.addEventListener('click', function () { startGame(g); });
      var menu = el('button', 'primary', 'Chọn trò khác');
      menu.type = 'button';
      menu.addEventListener('click', renderGameMenu);
      box.appendChild(again);
      box.appendChild(menu);
      play.appendChild(box);
    }

    showQ();
  }

  // ---------- kiến thức nhanh ----------
  (function renderKnowledge() {
    var box = el('div', 'pad');
    box.appendChild(el('h2', null, 'Kiến thức nhanh'));
    (window.MEDI_KNOWLEDGE || []).forEach(function (s, idx) {
      var d = el('details');
      if (idx === 0) d.open = true;
      d.appendChild(el('summary', null, s.title));
      s.lines.forEach(function (l) {
        var bullet = /^[–\-•]\s*/.test(l);
        d.appendChild(el('p', bullet ? 'b' : null, bullet ? '• ' + l.replace(/^[–\-•]\s*/, '') : l));
      });
      box.appendChild(d);
    });
    tabs.know.appendChild(box);
  })();
})();
