/* Квиз "Угадай, чьё". Данные: quiz-data.js (window.RT_QUIZ). */
(function () {
    'use strict';
    var D = window.RT_QUIZ;
    var root = document.getElementById('quiz');
    if (!D || !root) return;

    var ICON = {
        ok: '<svg class="qz-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square" aria-hidden="true"><path d="M2.5 8.5l3.5 3.5 7.5-8"/></svg>',
        no: '<svg class="qz-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13"/></svg>',
        next: '<svg class="qz-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square" aria-hidden="true"><path d="M2 8h11M9 4l4 4-4 4"/></svg>'
    };

    // что уже выпадало: вопросы (чтобы не повторялись) и сколько раз каждый герой был ответом
    var KEY = 'rt-quiz';
    var memo = { used: {}, seen: {} };
    try { var saved = JSON.parse(localStorage.getItem(KEY)); if (saved && saved.used && saved.seen) memo = saved; } catch (e) {}
    function remember() { try { localStorage.setItem(KEY, JSON.stringify(memo)); } catch (e) {} }
    var round = null;   // { items: [{q, options, picked}], i }

    // раунд на ходу (memo.cur) лежит там же: если страница перезагрузилась посреди раунда, он не пропадает
    var FRESH = 12 * 3600 * 1000;
    function findQ(id) {
        for (var j = 0; j < D.questions.length; j++) if (D.questions[j].id === id) return D.questions[j];
        return null;
    }
    function keepRound() {
        memo.cur = { t: Date.now(), i: round.i, items: round.items.map(function (it) { return { id: it.q.id, o: it.options, p: it.picked }; }) };
        remember();
    }
    function savedRound() {
        var c = memo.cur;
        if (!c || !Array.isArray(c.items) || !c.items.length || !(Date.now() - c.t < FRESH)) return null;
        var items = [];
        for (var i = 0; i < c.items.length; i++) {
            var x = c.items[i], qq = findQ(x.id);
            // вопросы могли поменяться с прошлого раза: такой раунд не продолжаем
            if (!qq || !Array.isArray(x.o) || x.o.indexOf(qq.a) < 0 || (x.p && x.o.indexOf(x.p) < 0)) return null;
            for (var j = 0; j < x.o.length; j++) if (!D.cast[x.o[j]]) return null;
            items.push({ q: qq, options: x.o, picked: x.p || null });
        }
        var at = c.i | 0;
        if (at < 0 || at >= items.length) return null;
        return { i: at, items: items };
    }
    function resume(r) {
        round = r;
        showQuestion();
        if (round.items[round.i].picked) paint(false);
    }

    // язык: как у сайта (quiz-lang.js). L(строка) – английский вариант, если он есть и выбран английский
    var LG = window.RT_LANG || { get: function () { return 'ru'; }, on: function () {}, add: function () {}, t: function (s) { return s; } };
    var L = LG.t;
    function en() { return LG.get() === 'en'; }
    LG.add({
        'чья тачка, чей аркан, чей запрос в гугл': 'whose ride, whose tarot card, whose Google search',
        'Начать': 'Start', 'Начать заново': 'Start over', 'Прошлый раунд: ': 'Last round: ', ' из ': ' of ',
        'Верно, это ': "Correct, it's ", 'Мимо. Это ': "Miss. It's ", 'Итог': 'Result', 'Дальше': 'Next',
        'Ещё раунд': 'Another round', 'К персонажам': 'To characters'
    });
    var view = null;   // чем перерисовать экран, на котором стоим, когда переключили язык
    LG.on(function () { if (view) view(); });

    // прошлый раунд (memo.last10) лежит там же: если уйти со страницы и вернуться, его итог можно открыть со старта
    function lastRound() {
        var l = memo.last10;
        if (!Array.isArray(l) || !l.length) return null;
        var items = [];
        for (var i = 0; i < l.length; i++) {
            var q = null;
            for (var j = 0; j < D.questions.length; j++) if (D.questions[j].id === l[i].id) { q = D.questions[j]; break; }
            // вопросы могли поменяться с прошлого раза: такой раунд не показываем
            if (!q || !D.cast[l[i].p] || !Array.isArray(l[i].o)) return null;
            items.push({ q: q, options: l[i].o, picked: l[i].p });
        }
        return items;
    }

    function esc(s) {   // строки данных переводит сам: словарь знает только точные русские строки теста
        return String(L(s)).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    function shuffle(a) {
        a = a.slice();
        for (var i = a.length - 1; i > 0; i--) {
            var j = Math.floor(Math.random() * (i + 1));
            var t = a[i]; a[i] = a[j]; a[j] = t;
        }
        return a;
    }
    function two(n) { return n < 10 ? '0' + n : '' + n; }

    // свежие вопросы про героя; если кончились, его вопросы этого вида идут по второму кругу
    function freshFor(k, kind) {
        var all = D.questions.filter(function (q) { return q.a === k && q.kind === kind; });
        var left = all.filter(function (q) { return !memo.used[q.id]; });
        if (!left.length) { all.forEach(function (q) { delete memo.used[q.id]; }); left = all; }
        return shuffle(left);
    }

    function newRound() {
        var total = D.round, loreN = D.loreInRound;
        // герои раунда: все разные. Первыми идут те, кого не было в прошлом раунде, потом те, кто реже был ответом.
        // Так за любые два раунда подряд ответом побывает каждый.
        var last = memo.last || [];
        var keys = shuffle(Object.keys(D.cast)).sort(function (a, b) {
            var la = last.indexOf(a) >= 0 ? 1 : 0, lb = last.indexOf(b) >= 0 ? 1 : 0;
            return (la - lb) || ((memo.seen[a] || 0) - (memo.seen[b] || 0));   // сперва те, кого не было в прошлом раунде
        }).slice(0, total);
        keys = shuffle(keys);

        var picked = [], sets = {}, lore = 0;
        keys.forEach(function (k) {
            var q = null;
            if (lore < loreN) { q = freshFor(k, 'lore')[0] || null; if (q) lore++; }
            if (!q) {
                var pool = freshFor(k, 'set');
                q = pool.filter(function (x) { return !sets[x.set]; })[0] || pool[0];   // сетки в раунде стараемся не повторять
            }
            if (!q) return;
            sets[q.set] = true;
            picked.push(q);
        });
        picked = shuffle(picked);
        picked.forEach(function (q) { memo.used[q.id] = true; memo.seen[q.a] = (memo.seen[q.a] || 0) + 1; });
        memo.last = picked.map(function (q) { return q.a; });
        remember();
        round = {
            i: 0,
            items: picked.map(function (q) {
                // must – кто обязан стоять среди вариантов остальные места добираются случайно
                var must = q.must || [];
                var rest = shuffle(q.pool.filter(function (k) { return must.indexOf(k) < 0; }));
                return { q: q, options: shuffle([q.a].concat(must, rest).slice(0, 4)), picked: null };
            })
        };
        keepRound();
        showQuestion();
    }

    var shownAt = 0;   // когда нарисован экран: первые доли секунды нажатия не считаются (двойной клик по "Начать" / "Дальше")
    function screen(html) {
        root.innerHTML = '<div class="qz-screen">' + html + '</div>';
        shownAt = Date.now();
        tapAt = lastTap;
    }

    // нажатие в то же место сразу после смены экрана не считается. На телефоне под пальцем, которым жали "Дальше"
    // или прошлый ответ, оказывается вариант следующего вопроса: второй тап выбирал его сам
    var lastTap = null, tapAt = null;
    document.addEventListener('click', function (e) { if (e.clientX || e.clientY) lastTap = { x: e.clientX, y: e.clientY }; }, true);
    function sameSpot(e) {
        return !!tapAt && !!e && !!(e.clientX || e.clientY) && Date.now() - shownAt < 900 &&
            Math.abs(e.clientX - tapAt.x) < 56 && Math.abs(e.clientY - tapAt.y) < 56;
    }
    // страницу перезагрузили (телефон выгрузил вкладку, потянули вниз, обновили): тогда открываемся там, где стояли
    function reloaded() {
        try { var n = performance.getEntriesByType('navigation')[0]; return !!n && (n.type === 'reload' || n.type === 'back_forward'); }
        catch (e) { return false; }
    }

    // ─── старт ───
    function showStart() {
        view = showStart;
        var old = lastRound(), cur = savedRound();
        var strip = Object.keys(D.cast).map(function (k) {
            return '<img src="' + esc(D.cast[k].img) + '" alt="" width="84" height="104" loading="eager">';
        }).join('');
        screen(
            '<div class="qz-start">' +
              '<h1 class="page-title"><span>' + (en() ? 'Guess <span>whose</span>' : 'Угадай, <span>чьё</span>') + '</span></h1>' +
              '<p class="page-subtitle">' + L('чья тачка, чей аркан, чей запрос в гугл') + '</p>' +
              '<div class="qz-cast" aria-hidden="true">' + strip + '</div>' +
              (cur
                ? '<div class="qz-go"><button class="qz-btn" id="qzResume">' + (en() ? 'Continue from #' + two(cur.i + 1) : 'Продолжить с ' + two(cur.i + 1) + '-го') + ICON.next + '</button>' +
                  '<button class="qz-link" id="qzGo">' + L('Начать заново') + '</button></div>'
                : old
                ? '<div class="qz-go"><button class="qz-btn" id="qzGo">' + L('Начать') + ICON.next + '</button>' +
                  '<button class="qz-link" id="qzLast">' + L('Прошлый раунд: ') + old.filter(function (it) { return it.picked === it.q.a; }).length + L(' из ') + old.length + '</button></div>'
                : '<button class="qz-btn" id="qzGo">' + L('Начать') + ICON.next + '</button>') +
              '<p class="qz-note">' + D.round + (en() ? " questions per round. Every answer is the author's own words from her shitposts." : ' вопросов за раунд. Все ответы – слова автора из шитпоста.') + '</p>' +
            '</div>'
        );
        document.getElementById('qzGo').addEventListener('click', newRound);
        if (cur) document.getElementById('qzResume').addEventListener('click', function () { resume(cur); });
        else if (old) document.getElementById('qzLast').addEventListener('click', function () {
            round = { i: old.length - 1, items: old };
            showEnd();
        });
    }

    // ─── вопрос ───
    function track() {
        return round.items.map(function (it, n) {
            var c = it.picked ? (it.picked === it.q.a ? 'is-ok' : 'is-no') : (n === round.i ? 'is-now' : '');
            return '<i class="' + c + '"></i>';
        }).join('');
    }

    function showQuestion() {
        view = function () { showQuestion(); if (round.items[round.i].picked) paint(false); };
        var it = round.items[round.i], q = it.q;
        var big = String(L(q.show || q.q));
        var opts = it.options.map(function (k, n) {
            var c = D.cast[k];
            return '<button class="qz-opt" data-k="' + k + '">' +
                '<img src="' + esc(c.img) + '" alt="" width="512" height="768">' +
                '<span class="qz-opt-name"><span>' + esc(c.name) + '</span>' +
                '<span class="qz-opt-key" aria-hidden="true">' + (n + 1) + '</span>' +
                '<span class="qz-opt-mark" aria-hidden="true"></span></span>' +
                '</button>';
        }).join('');
        screen(
            '<div class="qz-osd"><span>' + two(round.i + 1) + ' / ' + two(round.items.length) + '</span>' +
              '<span class="qz-osd-tag">' + esc(q.tag) + '</span></div>' +
            '<div class="qz-track" id="qzTrack">' + track() + '</div>' +
            '<div class="qz-head">' +
              (q.show ? '<p class="qz-prompt">' + esc(q.q) + '</p>' : '') +
              '<p class="qz-big' + (big.length > 95 ? ' is-long' : '') + '">' + esc(big) + '</p>' +
            '</div>' +
            '<div class="qz-opts" id="qzOpts">' + opts + '</div>' +
            '<div class="qz-after" id="qzAfter" aria-live="polite"></div>'
        );
        document.getElementById('qzOpts').addEventListener('click', function (e) {
            var b = e.target.closest('.qz-opt');
            if (b && !sameSpot(e)) answer(b.getAttribute('data-k'));
        });
        window.scrollTo(0, 0);
    }

    function answer(k) {
        if (Date.now() - shownAt < 350) return;
        var it = round.items[round.i];
        if (it.picked) return;
        it.picked = k;
        keepRound();
        paint(true);
    }

    // ответ дан: красим варианты и показываем, чьё это. fresh – только что нажали (а не перерисовка при смене языка)
    function paint(fresh) {
        var it = round.items[round.i], q = it.q, k = it.picked;
        var right = k === q.a;
        var box = document.getElementById('qzOpts');
        box.classList.add('is-done');
        Array.prototype.forEach.call(box.children, function (b) {
            var bk = b.getAttribute('data-k');
            b.disabled = true;
            if (bk === q.a) { b.classList.add('is-right'); b.querySelector('.qz-opt-mark').innerHTML = ICON.ok; }
            else if (bk === k) { b.classList.add('is-wrong'); b.querySelector('.qz-opt-mark').innerHTML = ICON.no; }
        });
        document.getElementById('qzTrack').innerHTML = track();

        var name = D.cast[q.a].name;
        var last = round.i === round.items.length - 1;
        document.getElementById('qzAfter').innerHTML =
            '<div class="qz-reveal">' +
              '<p class="qz-verdict ' + (right ? 'is-ok' : 'is-no') + '">' + (right ? L('Верно, это ') : L('Мимо. Это ')) + esc(name) + '</p>' +
              (q.reveal ? '<p class="qz-proof">' + esc(q.reveal) + '</p>' : '') +
            '</div>' +
            '<div class="qz-next"><button class="qz-btn" id="qzNext">' + (last ? L('Итог') : L('Дальше')) + ICON.next + '</button></div>';
        var next = document.getElementById('qzNext');
        next.addEventListener('click', advance);
        if (!fresh) return;
        next.focus({ preventScroll: true });
        // на телефоне ответ может оказаться ниже экрана
        var after = document.getElementById('qzAfter');
        if (after.getBoundingClientRect().bottom > window.innerHeight) {
            after.scrollIntoView({ behavior: 'smooth', block: 'end' });
        }
    }

    function advance() {
        if (round.i < round.items.length - 1) { round.i++; keepRound(); showQuestion(); }
        else showEnd();
    }

    // ─── итог ───
    function showEnd() {
        view = showEnd;
        var n = round.items.filter(function (it) { return it.picked === it.q.a; }).length;
        var rank = '';
        (D.ranks || []).forEach(function (r) { if (n >= r.from) rank = r.text; });
        var rows = round.items.map(function (it) {
            var q = it.q, ok = it.picked === q.a, c = D.cast[q.a];
            return '<li class="' + (ok ? 'is-ok' : 'is-no') + '">' +
                '<span class="qz-log-mark">' + (ok ? ICON.ok : ICON.no) + '</span>' +
                '<img src="' + esc(c.img) + '" alt="" width="44" height="54">' +
                '<span class="qz-log-text">' + esc(q.show || q.q) +
                  '<span class="qz-log-who">' + (ok ? '' : '<s>' + esc(D.cast[it.picked].name) + '</s>') + esc(c.name) + '</span></span>' +
                '</li>';
        }).join('');
        screen(
            '<div class="qz-end">' +
              '<h1 class="qz-score"><b>' + n + '</b>' + L(' из ') + round.items.length + '</h1>' +
              (rank ? '<p class="qz-rank">' + esc(rank) + '</p>' : '') +
              '<div class="qz-end-actions">' +
                '<button class="qz-btn" id="qzAgain">' + L('Ещё раунд') + ICON.next + '</button>' +
                '<a class="qz-link" href="characters.html">' + L('К персонажам') + '</a>' +
              '</div>' +
              '<ol class="qz-log">' + rows + '</ol>' +
            '</div>'
        );
        document.getElementById('qzAgain').addEventListener('click', newRound);
        round.done = true;
        delete memo.cur;
        memo.last10 = round.items.map(function (it) { return { id: it.q.id, o: it.options, p: it.picked }; });
        remember();
        window.scrollTo(0, 0);
    }

    // клавиши: 1-4 выбрать, Enter дальше
    document.addEventListener('keydown', function (e) {
        if (!round || round.done || e.ctrlKey || e.metaKey || e.altKey) return;
        var it = round.items[round.i];
        if (!it.picked && e.key >= '1' && e.key <= '4') {
            var k = it.options[+e.key - 1];
            if (k) { e.preventDefault(); answer(k); }
        }
    });

    // портреты грузим заранее, чтобы варианты не моргали
    Object.keys(D.cast).forEach(function (k) { var im = new Image(); im.src = D.cast[k].img; });

    var back = reloaded() ? savedRound() : null;
    if (back) resume(back); else showStart();
})();
