/* Квиз по лору. Данные: lore-data.js (window.RT_LORE). */
(function () {
    'use strict';
    var D = window.RT_LORE;
    var root = document.getElementById('lore');
    if (!D || !root) return;

    var ICON = {
        ok: '<svg class="qz-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square" aria-hidden="true"><path d="M2.5 8.5l3.5 3.5 7.5-8"/></svg>',
        no: '<svg class="qz-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13"/></svg>',
        next: '<svg class="qz-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square" aria-hidden="true"><path d="M2 8h11M9 4l4 4-4 4"/></svg>',
        save: '<svg class="qz-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square" aria-hidden="true"><path d="M8 2v8M4.5 7L8 10.5 11.5 7M2.5 13.5h11"/></svg>'
    };
    /* Подпись на картинке результата */
    var SHARE_LINK = 'wewwaistyping.github.io/russkayatoska';
    var shot = null;   // { blob, url, name } – готовая картинка результата

    // язык: как у сайта (quiz-lang.js). L(строка) – английский вариант, если он есть и выбран английский
    var LG = window.RT_LANG || { get: function () { return 'ru'; }, on: function () {}, add: function () {}, t: function (s) { return s; } };
    var L = LG.t;
    function en() { return LG.get() === 'en'; }
    LG.add({
        'квиз по лору': 'lore quiz',
        'Верно': 'Correct', 'Мимо': 'Miss', 'Итог': 'Result', 'Дальше': 'Next',
        'Сохранить картинкой': 'Save as picture', 'Ещё раз': 'Again', 'К локациям': 'To locations',
        'Зажми картинку, чтобы сохранить': 'Press and hold the picture to save it',
        'Где мимо': 'Where you missed',
        'НАСКОЛЬКО ТЫ МЕСТНЫЙ': 'HOW LOCAL ARE YOU', 'РУССКАЯ ТОСКА': 'RUSSKAYA TOSKA', ' из ': ' of '
    });
    var view = null;   // чем перерисовать экран, на котором стоим, когда переключили язык
    LG.on(function () { if (view) view(); });
    var shownAt = 0;   // когда нарисован экран: первые доли секунды нажатия не считаются (двойной клик по "Начать" / "Дальше")

    var byId = {};
    D.questions.forEach(function (q) { byId[q.id] = q; });
    var secOf = {};
    D.sections.forEach(function (s) { secOf[s.id] = s; });

    // заход хранится в браузере: 50 вопросов за раз не всякий досидит, можно вернуться
    var KEY = 'rt-lore';
    var run = null;   // { ids: [...], opts: { id: [варианты по порядку] }, picks: { id: выбранный текст }, i }
    function load() {
        try {
            var s = JSON.parse(localStorage.getItem(KEY));
            if (!s || !Array.isArray(s.ids) || !s.ids.length || !s.opts || !s.picks) return null;
            // банк мог поменяться с прошлого раза: такой заход не продолжаем
            for (var n = 0; n < s.ids.length; n++) {
                var q = byId[s.ids[n]], o = s.opts[s.ids[n]];
                if (!q || !o || o.indexOf(q.a) < 0 || o.length !== q.wrong.length + 1) return null;
            }
            return s;
        } catch (e) { return null; }
    }
    function save() { try { localStorage.setItem(KEY, JSON.stringify(run)); } catch (e) {} }
    function forget() { try { localStorage.removeItem(KEY); } catch (e) {} }

    function esc(s) {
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
    function done(id) { return run.picks[id] !== undefined; }
    function right(id) { return run.picks[id] === byId[id].a; }

    // порядок: разделы идут по дороге (Труповолково, Пожухлово, Бесово), внутри раздела вопросы вперемешку
    function newRun(short) {
        var ids = [], opts = {};
        D.sections.forEach(function (s) {
            var qs = shuffle(D.questions.filter(function (q) { return q.sec === s.id; }));
            if (short) qs = qs.slice(0, D.shortPer);
            qs.forEach(function (q) { ids.push(q.id); opts[q.id] = shuffle([q.a].concat(q.wrong)); });
        });
        run = { ids: ids, opts: opts, picks: {}, i: 0 };
        save();
        showQuestion();
    }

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
        var saved = load();
        var left = saved ? saved.ids.filter(function (id) { return saved.picks[id] === undefined; }).length : 0;
        // все ответы даны: заход закончен, на старте предлагаем открыть его итог или начать заново
        var finished = !!saved && !left;
        // на старте три остановки: оба раздела про Труповолково считаются вместе
        var stops = [], seen = {};
        D.sections.forEach(function (s) {
            var n = D.questions.filter(function (q) { return q.sec === s.id; }).length;
            if (seen[s.name]) { seen[s.name].n += n; return; }
            seen[s.name] = { name: s.name, n: n };
            stops.push(seen[s.name]);
        });
        var route = stops.map(function (s) {
            return '<li><b>' + esc(s.name) + '</b><span>' + two(s.n) + '</span></li>';
        }).join('');
        var total = D.questions.length;
        var tAll = (en() ? 'Start over, all ' : 'Заново, все ') + total, tShort = (en() ? 'Short, ' : 'Короткий, ') + D.short;
        var buttons = finished
            ? '<button class="qz-btn" id="lrLast">' + (en() ? 'My result: ' : 'Мой результат: ') + saved.ids.filter(function (id) { return saved.picks[id] === byId[id].a; }).length + L(' из ') + saved.ids.length + ICON.next + '</button>' +
              '<button class="qz-link" id="lrAll">' + tAll + '</button>' +
              '<button class="qz-link" id="lrShort">' + tShort + '</button>'
            : saved
            ? '<button class="qz-btn" id="lrResume">' + (en() ? 'Continue from #' + two(saved.ids.length - left + 1) : 'Продолжить с ' + two(saved.ids.length - left + 1) + '-го') + ICON.next + '</button>' +
              '<button class="qz-link" id="lrAll">' + tAll + '</button>' +
              '<button class="qz-link" id="lrShort">' + tShort + '</button>'
            : '<button class="qz-btn" id="lrAll">' + (en() ? 'All ' : 'Все ') + total + ICON.next + '</button>' +
              '<button class="qz-link" id="lrShort">' + tShort + '</button>';
        screen(
            '<div class="qz-start">' +
              '<h1 class="page-title"><span>' + (en() ? 'How <span>local</span> are you' : 'Насколько ты <span>местный</span>') + '</span></h1>' +
              '<p class="page-subtitle">' + L('квиз по лору') + '</p>' +
              '<ol class="lr-route">' + route + '</ol>' +
              '<div class="lr-go">' + buttons + '</div>' +
              '<p class="qz-note">' + total + (en() ? ' questions on Russkaya Toska lore. You can close the page and come back: your answers are saved.' : ' вопросов по лору русской тоски. Можно закрыть и вернуться: ответы сохранятся.') + '</p>' +
            '</div>'
        );
        document.getElementById('lrAll').addEventListener('click', function () { newRun(false); });
        document.getElementById('lrShort').addEventListener('click', function () { newRun(true); });
        if (finished) document.getElementById('lrLast').addEventListener('click', function () { run = saved; showEnd(); });
        else if (saved) document.getElementById('lrResume').addEventListener('click', function () {
            run = saved;
            run.i = 0;
            while (run.i < run.ids.length - 1 && done(run.ids[run.i])) run.i++;
            showQuestion();
        });
    }

    // ─── вопрос ───
    // полоска: по куску на раздел, в куске по чёрточке на вопрос
    function track() {
        var groups = [], cur = null;
        run.ids.forEach(function (id, n) {
            var sec = byId[id].sec;
            if (!cur || cur.sec !== sec) { cur = { sec: sec, cells: [] }; groups.push(cur); }
            cur.cells.push('<i class="' + (done(id) ? (right(id) ? 'is-ok' : 'is-no') : (n === run.i ? 'is-now' : '')) + '"></i>');
        });
        return groups.map(function (g) {
            return '<span style="flex:' + g.cells.length + '">' + g.cells.join('') + '</span>';
        }).join('');
    }

    function showQuestion() {
        view = function () { showQuestion(); if (done(run.ids[run.i])) paint(false); };
        var id = run.ids[run.i], q = byId[id], s = secOf[q.sec];
        var opts = run.opts[id].map(function (t, n) {
            return '<button class="lr-opt" data-n="' + n + '">' +
                '<span class="lr-opt-key" aria-hidden="true">' + (n + 1) + '</span>' +
                '<span>' + esc(t) + '</span>' +
                '<span class="lr-opt-mark" aria-hidden="true"></span>' +
                '</button>';
        }).join('');
        screen(
            '<div class="qz-osd"><span>' + two(run.i + 1) + ' / ' + two(run.ids.length) + '</span>' +
              '<span class="qz-osd-tag">' + esc(s.name) + (s.sub ? '<span class="lr-osd-sub">' + esc(s.sub) + '</span>' : '') + '</span></div>' +
            '<div class="lr-track" id="lrTrack">' + track() + '</div>' +
            '<div class="qz-head">' +
              '<p class="qz-big' + (L(q.q).length > 70 ? ' is-long' : '') + '">' + esc(q.q) + '</p>' +
            '</div>' +
            '<div class="lr-opts" id="lrOpts">' + opts + '</div>' +
            '<div class="qz-after" id="lrAfter" aria-live="polite"></div>'
        );
        document.getElementById('lrOpts').addEventListener('click', function (e) {
            var b = e.target.closest('.lr-opt');
            if (b && !sameSpot(e)) answer(+b.getAttribute('data-n'));
        });
        window.scrollTo(0, 0);
    }

    function answer(n) {
        var id = run.ids[run.i];
        if (done(id) || Date.now() - shownAt < 350) return;
        var picked = run.opts[id][n];
        if (picked === undefined) return;
        run.picks[id] = picked;
        save();
        paint(true);
    }

    // ответ дан: красим варианты и показываем "верно / мимо". fresh – только что нажали (а не перерисовка при смене языка)
    function paint(fresh) {
        var id = run.ids[run.i], q = byId[id];
        var n = run.opts[id].indexOf(run.picks[id]);
        var ok = run.picks[id] === q.a;
        var box = document.getElementById('lrOpts');
        box.classList.add('is-done');
        Array.prototype.forEach.call(box.children, function (b, k) {
            var t = run.opts[id][k];
            b.disabled = true;
            if (t === q.a) { b.classList.add('is-right'); b.querySelector('.lr-opt-mark').innerHTML = ICON.ok; }
            else if (k === n) { b.classList.add('is-wrong'); b.querySelector('.lr-opt-mark').innerHTML = ICON.no; }
        });
        document.getElementById('lrTrack').innerHTML = track();

        var last = run.i === run.ids.length - 1;
        document.getElementById('lrAfter').innerHTML =
            '<div class="qz-reveal">' +
              '<p class="qz-verdict ' + (ok ? 'is-ok' : 'is-no') + '">' + (ok ? L('Верно') : L('Мимо')) + '</p>' +
              (q.reveal ? '<p class="qz-proof">' + esc(q.reveal) + '</p>' : '') +
              (q.who ? '<p class="lr-who">' + esc(q.who) + '</p>' : '') +
            '</div>' +
            '<div class="qz-next"><button class="qz-btn" id="lrNext">' + (last ? L('Итог') : L('Дальше')) + ICON.next + '</button></div>';
        var next = document.getElementById('lrNext');
        next.addEventListener('click', advance);
        if (!fresh) return;
        next.focus({ preventScroll: true });
        // на телефоне ответ может оказаться ниже экрана
        var after = document.getElementById('lrAfter');
        if (after.getBoundingClientRect().bottom > window.innerHeight) {
            after.scrollIntoView({ behavior: 'smooth', block: 'end' });
        }
    }

    function advance() {
        if (run.i < run.ids.length - 1) { run.i++; save(); showQuestion(); }
        else showEnd();
    }

    // ─── итог ───
    function showEnd() {
        view = showEnd;
        var total = run.ids.length;
        var n = run.ids.filter(right).length;
        var rank = '';
        (D.ranks || []).forEach(function (r) { if (n / total >= r.from) rank = L(r.text); });
        var rows = D.sections.map(function (s) {
            var ids = run.ids.filter(function (id) { return byId[id].sec === s.id; });
            return { name: L(s.name), sub: L(s.sub), ids: ids, marks: ids.map(right), ok: ids.filter(right).length };
        }).filter(function (r) { return r.ids.length; });
        var parts = rows.map(function (r) {
            var s = r, ids = r.ids, ok = r.ok;
            return '<div class="lr-part">' +
                '<span class="lr-part-name">' + esc(s.name) + (s.sub ? '<small>' + esc(s.sub) + '</small>' : '') + '</span>' +
                '<span class="lr-part-n">' + two(ok) + ' / ' + two(ids.length) + '</span>' +
                '<span class="lr-part-bar" aria-hidden="true">' + ids.map(function (id) { return '<i class="' + (right(id) ? 'is-ok' : '') + '"></i>'; }).join('') + '</span>' +
                '</div>';
        }).join('');
        var miss = run.ids.filter(function (id) { return !right(id); }).map(function (id) {
            var q = byId[id];
            return '<li><p class="qz-log-text lr-miss-q">' + esc(q.q) + '</p>' +
                '<p class="lr-miss-a"><s>' + esc(run.picks[id]) + '</s>' + esc(q.a) + '</p></li>';
        }).join('');
        screen(
            '<div class="qz-end">' +
              '<h1 class="qz-score"><b>' + n + '</b>' + L(' из ') + total + '</h1>' +
              (rank ? '<p class="qz-rank">' + esc(rank) + '</p>' : '') +
              '<div class="lr-parts">' + parts + '</div>' +
              '<div class="qz-end-actions">' +
                '<button class="qz-btn" id="lrSave">' + L('Сохранить картинкой') + ICON.save + '</button>' +
                '<button class="qz-link" id="lrAgain">' + L('Ещё раз') + '</button>' +
                '<a class="qz-link" href="locations-list.html">' + L('К локациям') + '</a>' +
              '</div>' +
              '<div class="lr-shot" id="lrShotBox" hidden>' +
                '<img id="lrShot" alt="' + n + L(' из ') + total + '" width="1080" height="1350">' +
                '<p class="lr-shot-hint">' + L('Зажми картинку, чтобы сохранить') + '</p>' +
              '</div>' +
              (miss ? '<p class="lr-miss-title">' + L('Где мимо') + '</p><ol class="lr-miss">' + miss + '</ol>' : '') +
            '</div>'
        );
        document.getElementById('lrAgain').addEventListener('click', function () { run = null; showStart(); window.scrollTo(0, 0); });
        var saveBtn = document.getElementById('lrSave');
        saveBtn.addEventListener('click', saveShot);
        saveBtn.disabled = true;   // пока картинка рисуется
        // итог остаётся в памяти браузера: если уйти со страницы и вернуться, его можно открыть со старта
        run.over = true;
        save();
        window.scrollTo(0, 0);

        // картинку рисуем сразу: телефон отдаёт "поделиться" только прямо из нажатия, ждать там нельзя
        var mine = run;
        if (shot) { URL.revokeObjectURL(shot.url); shot = null; }
        drawShot(n, total, rank, rows).then(function (blob) {
            if (!blob || run !== mine) return;
            shot = { blob: blob, url: URL.createObjectURL(blob), name: 'russkaya-toska-lor-' + n + '-iz-' + total + '.png' };
            var img = document.getElementById('lrShot');
            if (img) img.src = shot.url;
            saveBtn.disabled = false;
        }).catch(function () { saveBtn.hidden = true; });   // картинка не получилась: кнопку убираем, а не оставляем мёртвой
    }

    function saveShot() {
        if (!shot) return;
        var file = null;
        try { file = new File([shot.blob], shot.name, { type: 'image/png' }); } catch (e) {}
        var touch = window.matchMedia('(pointer: coarse)').matches;
        var box = document.getElementById('lrShotBox');
        if (touch && file && navigator.canShare && navigator.canShare({ files: [file] })) {
            // в меню "поделиться" не всегда есть "сохранить": картинку показываем и на странице, её можно зажать
            box.hidden = false;
            navigator.share({ files: [file] }).catch(function () {});
            return;
        }
        var a = document.createElement('a');
        a.href = shot.url; a.download = shot.name;
        document.body.appendChild(a); a.click(); a.remove();
        // во встроенных браузерах (телеграм и т.п.) скачивание молча не срабатывает:
        // тогда картинка встаёт прямо на странице, её можно зажать и сохранить
        if (touch) {
            box.hidden = false;
            box.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
    }

    // ─── картинка результата, 1080×1350: счёт и дорога по местам ───
    function spaced(ctx, text, x, y, gap) {
        Array.from(text).forEach(function (ch) { ctx.fillText(ch, x, y); x += ctx.measureText(ch).width + gap; });
        return x;
    }
    function drawShot(n, total, rank, rows) {
        var W = 1080, H = 1350, PAD = 64;
        var FD = "'Dela Gothic One', sans-serif", FH = "'Unbounded', sans-serif",
            FB = "'Yanone Kaffeesatz', sans-serif", FP = "'Press Start 2P', monospace";
        var names = rows.map(function (r) { return r.name + r.sub; }).join('');
        var fonts = Promise.resolve();
        if (document.fonts && document.fonts.load) {
            fonts = Promise.race([
                Promise.all([
                    document.fonts.load('400px ' + FD, '0123456789из of' + names + L('РУССКАЯ ТОСКА')),
                    document.fonts.load('700 22px ' + FH, L('НАСКОЛЬКО ТЫ МЕСТНЫЙ') + names.toUpperCase()),
                    document.fonts.load('400 22px ' + FH, SHARE_LINK),
                    document.fonts.load('400 44px ' + FB, rank || 'а'),
                    document.fonts.load('26px ' + FP, 'REC 25.12.2026 0123456789 /')
                ]),
                new Promise(function (ok) { setTimeout(ok, 3500); })
            ]).catch(function () {});
        }
        return fonts.then(function () {
            var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
            var c = cv.getContext('2d');
            c.fillStyle = '#0a0a0a'; c.fillRect(0, 0, W, H);
            c.textBaseline = 'alphabetic'; c.textAlign = 'left';

            // REC и дата
            c.fillStyle = '#ff2d6b'; c.beginPath(); c.arc(PAD + 13, 86, 13, 0, Math.PI * 2); c.fill();
            c.fillStyle = '#e8e4df'; c.font = '26px ' + FP; c.fillText('REC', PAD + 42, 99);
            c.textAlign = 'right'; c.fillText('25.12.2026', W - PAD, 99); c.textAlign = 'left';

            c.fillStyle = '#b8f227'; c.font = '700 22px ' + FH;
            spaced(c, L('НАСКОЛЬКО ТЫ МЕСТНЫЙ'), PAD, 236, 5);

            // счёт: цифра во всю ширину, "из N" рядом
            var num = String(n), tail = L(' из ').slice(1) + total;
            var size = 420, tsize, wn, wt;
            do {
                size -= 10; tsize = Math.round(size * 0.24);
                c.font = size + 'px ' + FD; wn = c.measureText(num).width;
                c.font = tsize + 'px ' + FD; wt = c.measureText(tail).width;
            } while (wn + 34 + wt > W - PAD * 2 && size > 200);
            var yn = 262 + size * 0.8;
            c.font = size + 'px ' + FD;
            c.fillStyle = '#ff2d6b'; c.fillText(num, PAD - 10 + 9, yn + 9);
            c.fillStyle = '#e8e4df'; c.fillText(num, PAD - 10, yn);
            c.font = tsize + 'px ' + FD; c.fillStyle = '#888';
            c.fillText(tail, PAD - 10 + wn + 34, yn);
            var y = yn + 40;
            if (rank) {
                // оценка: в одну строку, длинную ужимаем по ширине
                var rs = 50;
                do { rs -= 2; c.font = '400 ' + rs + 'px ' + FB; } while (c.measureText(rank).width > W - PAD * 2 && rs > 30);
                c.fillStyle = '#f0e6d2';
                c.fillText(rank, PAD, y + 34); y += 62;
            }

            // сбой трекинга по цифре, как на кассете
            c.drawImage(cv, 0, yn - size * 0.42, W, 20, 26, yn - size * 0.42, W, 20);
            c.drawImage(cv, 0, yn - size * 0.42 + 20, W, 6, -16, yn - size * 0.42 + 20, W, 6);

            // дорога: по строке на место, в строке по делению на вопрос
            var bottom = H - 150, step = Math.min(124, (bottom - y - 20) / rows.length);
            var y0 = bottom - step * rows.length + 20;
            rows.forEach(function (r, k) {
                var yy = y0 + k * step;
                c.fillStyle = '#e8e4df'; c.font = '40px ' + FD;
                c.fillText(r.name, PAD, yy + 40);
                if (r.sub) {
                    var x = PAD + c.measureText(r.name).width + 18;
                    c.fillStyle = '#888'; c.font = '700 17px ' + FH;
                    spaced(c, r.sub.toUpperCase(), x, yy + 38, 3);
                }
                c.fillStyle = '#b8f227'; c.font = '22px ' + FP; c.textAlign = 'right';
                c.fillText(two(r.ok) + ' / ' + two(r.marks.length), W - PAD, yy + 40); c.textAlign = 'left';
                var gap = 5, w = (W - PAD * 2 - gap * (r.marks.length - 1)) / r.marks.length;
                r.marks.forEach(function (ok, i) {
                    c.fillStyle = ok ? '#b8f227' : '#ff2d6b';
                    c.fillRect(PAD + i * (w + gap), yy + 62, w, 12);
                });
            });

            // строки развёртки и зерно
            c.fillStyle = 'rgba(0,0,0,0.22)';
            for (var ly = 0; ly < H; ly += 4) c.fillRect(0, ly, W, 1);
            for (var g = 0; g < 7000; g++) {
                c.fillStyle = 'rgba(255,255,255,' + (0.02 + Math.random() * 0.05) + ')';
                c.fillRect(Math.random() * W, Math.random() * H, 2, 2);
            }

            c.fillStyle = 'rgba(232,228,223,0.2)'; c.fillRect(PAD, H - 108, W - PAD * 2, 1);
            c.fillStyle = '#b8f227'; c.font = '26px ' + FD; c.fillText(L('РУССКАЯ ТОСКА'), PAD, H - 58);
            c.fillStyle = '#888'; c.font = '400 19px ' + FH; c.textAlign = 'right';
            c.fillText(SHARE_LINK, W - PAD, H - 60);

            return new Promise(function (ok) { cv.toBlob(ok, 'image/png'); });
        });
    }

    // клавиши: 1-4 выбрать, Enter дальше (кнопка "Дальше" получает фокус сама)
    document.addEventListener('keydown', function (e) {
        if (!run || run.over || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
        var id = run.ids[run.i];
        if (!done(id) && e.key >= '1' && e.key <= '4') { e.preventDefault(); answer(+e.key - 1); }
    });

    // страница перезагрузилась посреди захода: открываемся на том же вопросе, а не на старте
    var back = reloaded() ? load() : null;
    if (back && back.ids.some(function (id) { return back.picks[id] === undefined; })) {
        run = back;
        if (!(run.i >= 0 && run.i < run.ids.length)) run.i = 0;
        showQuestion();
        if (done(run.ids[run.i])) paint(false);
    } else showStart();
})();
