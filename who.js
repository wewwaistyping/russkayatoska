/* Тест "Кто ты из русской тоски". Данные: who-data.js (window.RT_WHO), механика: who-engine.js. */
(function () {
    'use strict';
    var D = window.RT_WHO, E = window.RT_WHO_ENGINE;
    var root = document.getElementById('who');
    if (!D || !E || !root) return;

    /* Статистика: адрес приёмника. Что именно уходит, см. statSend ниже. Пустая строка = ничего не уходит. */
    var STAT_URL = 'https://script.google.com/macros/s/AKfycbx_JHX_j285Kw7tUa3Mi-GFux1PwIHayNiMRrIU_Gml0nc1bBQ9Z4s_IhRiT-q8TGgJEw/exec';
    /* Подпись на картинке результата */
    var SHARE_LINK = 'wewwaistyping.github.io/russkayatoska';

    var ICON = {
        next: '<svg class="qz-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square" aria-hidden="true"><path d="M2 8h11M9 4l4 4-4 4"/></svg>',
        save: '<svg class="qz-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square" aria-hidden="true"><path d="M8 2v8M4.5 7L8 10.5 11.5 7M2.5 13.5h11"/></svg>'
    };
    var game = null, step = null, locked = false, shot = null;

    // прохождение на ходу лежит в памяти браузера: если страница перезагрузилась посреди теста, оно не пропадает.
    // Порядок вопросов получается из зерна, поэтому хватает зерна и списка ответов: они проигрываются заново
    var RUN = 'rt-who-run', FRESH = 12 * 3600 * 1000, seed = 0, given = [];
    function prng(a) {
        return function () {
            a |= 0; a = a + 0x6D2B79F5 | 0;
            var t = Math.imul(a ^ a >>> 15, 1 | a);
            t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
            return ((t ^ t >>> 14) >>> 0) / 4294967296;
        };
    }
    function keepRun() { try { localStorage.setItem(RUN, JSON.stringify({ n: D.questions.length, seed: seed, ks: given, t: Date.now() })); } catch (e) {} }
    function dropRun() { try { localStorage.removeItem(RUN); } catch (e) {} }
    function savedRun() {
        try {
            var s = JSON.parse(localStorage.getItem(RUN));
            if (!s || s.n !== D.questions.length || !Array.isArray(s.ks) || !s.ks.length || !(Date.now() - s.t < FRESH)) return null;
            var g = E.create(D, prng(s.seed));
            for (var i = 0; i < s.ks.length; i++) {
                var st = g.next();
                if (!st || st.chars.indexOf(s.ks[i]) < 0) return null;
                g.pick(s.ks[i]);
            }
            if (!g.next()) return null;   // всё отвечено: это уже результат, он лежит отдельно
            return { game: g, seed: s.seed, ks: s.ks.slice() };
        } catch (e) { return null; }
    }
    function resume(r) {
        game = r.game; seed = r.seed; given = r.ks;
        if (shot) { try { URL.revokeObjectURL(shot.url); } catch (e) {} }
        shot = null;
        nextStep();
    }

    // язык: как у сайта (quiz-lang.js). L(строка) – английский вариант, если он есть и выбран английский
    var LG = window.RT_LANG || { get: function () { return 'ru'; }, on: function () {}, add: function () {}, t: function (s) { return s; } };
    var L = LG.t;
    function en() { return LG.get() === 'en'; }
    LG.add({
        'Начать': 'Start', 'Пройти заново': 'Start over', 'Мой результат: ': 'My result: ',
        'Зажми картинку, чтобы сохранить': 'Press and hold the picture to save it',
        'Кто ты из русской тоски': 'Who are you in Russkaya Toska', 'КТО ТЫ ИЗ РУССКОЙ ТОСКИ': 'WHO ARE YOU IN RUSSKAYA TOSKA',
        'Сохранить картинкой': 'Save as picture', 'Ещё раз': 'Again', 'К персонажу': 'To the character',
        'Твои ответы': 'Your answers', 'Рядом: ': 'Close: ', ', остальное': ', the rest', 'РУССКАЯ ТОСКА': 'RUSSKAYA TOSKA',
        'шумный': 'loud', 'шумная': 'loud', 'тихий': 'quiet', 'тихая': 'quiet',
        'ответственный': 'responsible', 'ответственная': 'responsible', 'беспечный': 'carefree', 'беспечная': 'carefree',
        'жёсткий': 'tough', 'жёсткая': 'tough', 'мягкий': 'soft', 'мягкая': 'soft',
        'скрытный': 'guarded', 'скрытная': 'guarded', 'прямой': 'straightforward', 'прямая': 'straightforward',
        'собранный': 'organized', 'собранная': 'organized', 'хаотичный': 'chaotic', 'хаотичная': 'chaotic',
        'творческий': 'creative', 'творческая': 'creative', 'практичный': 'practical', 'практичная': 'practical',
        'оптимист': 'an optimist', 'оптимистка': 'an optimist', 'пессимист': 'a pessimist', 'пессимистка': 'a pessimist'
    });
    var view = null;       // чем перерисовать экран, на котором стоим, когда переключили язык
    var lastShown = null;  // результат, который сейчас на экране
    LG.on(function () { if (view) view(); });
    var shownAt = 0;   // когда нарисован экран: первые доли секунды нажатия не считаются (двойной клик)

    // прошлый результат лежит в памяти браузера: если уйти со страницы и вернуться, его можно открыть со старта
    var KEY = 'rt-who';
    function keep(res, picks) {
        try {
            localStorage.setItem(KEY, JSON.stringify({ n: D.questions.length, res: { winner: res.winner, near: res.near, profile: res.profile }, picks: picks }));
        } catch (e) {}
    }
    function kept() {
        try {
            var s = JSON.parse(localStorage.getItem(KEY));
            // тест мог поменяться с прошлого раза: такой результат не показываем
            if (!s || s.n !== D.questions.length || !s.res || !D.cast[s.res.winner] || !Array.isArray(s.picks) || !s.picks.length) return null;
            if (!Array.isArray(s.res.near) || !Array.isArray(s.res.profile)) return null;
            for (var i = 0; i < s.res.near.length; i++) if (!D.cast[s.res.near[i]]) return null;
            for (var j = 0; j < s.picks.length; j++) {
                var q = D.questions[s.picks[j].q];
                if (!q || !q.opts[s.picks[j].k] || !D.cast[s.picks[j].k]) return null;
            }
            return s;
        } catch (e) { return null; }
    }

    function esc(s) {   // строки данных переводит сам: словарь знает только точные русские строки теста
        return String(L(s)).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    function two(n) { return n < 10 ? '0' + n : '' + n; }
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
        game = null; step = null;
        view = showStart;
        var old = kept(), cur = savedRun();
        var strip = Object.keys(D.cast).map(function (k) {
            return '<img src="' + esc(D.cast[k].img) + '" alt="" width="84" height="104" loading="eager">';
        }).join('');
        screen(
            '<div class="qz-start">' +
              '<h1 class="page-title"><span>' + (en() ? 'Who are you <span>in Russkaya Toska</span>' : 'Кто ты <span>из русской тоски</span>') + '</span></h1>' +
              '<div class="qz-cast" aria-hidden="true">' + strip + '</div>' +
              (cur
                ? '<div class="qz-go"><button class="qz-btn" id="whResume">' + (en() ? 'Continue from #' + two(cur.ks.length + 1) : 'Продолжить с ' + two(cur.ks.length + 1) + '-го') + ICON.next + '</button>' +
                  '<button class="qz-link" id="whGo">' + L('Пройти заново') + '</button></div>'
                : old
                ? '<div class="qz-go"><button class="qz-btn" id="whLast">' + L('Мой результат: ') + esc(D.cast[old.res.winner].name) + ICON.next + '</button>' +
                  '<button class="qz-link" id="whGo">' + L('Пройти заново') + '</button></div>'
                : '<button class="qz-btn" id="whGo">' + L('Начать') + ICON.next + '</button>') +
              '<p class="qz-note">' + (D.laps * Math.ceil(Object.keys(D.cast).length / D.per)) + (en() ? ' questions, ' : ' вопросов, ') + Object.keys(D.cast).length + (en() ? " characters. Every answer is the author's own words.</p>" : ' человек. Все ответы – слова автора.</p>') +
            '</div>'
        );
        document.getElementById('whGo').addEventListener('click', start);
        if (cur) document.getElementById('whResume').addEventListener('click', function () { resume(cur); });
        else if (old) document.getElementById('whLast').addEventListener('click', function () { showResult(old); });
    }

    function start() {
        seed = (Math.random() * 4294967296) >>> 0;
        given = [];
        dropRun();
        game = E.create(D, prng(seed));
        if (shot) { try { URL.revokeObjectURL(shot.url); } catch (e) {} }
        shot = null;
        nextStep();
    }
    function nextStep() {
        step = game.next();
        locked = false;
        if (step) showQuestion(); else showResult();
    }

    // ─── вопрос ───
    function showQuestion() {
        view = showQuestion;
        var q = D.questions[step.q], done = game.picks().length;
        var total = Math.max(game.total(), done + 1);
        var track = '';
        for (var i = 0; i < total; i++) track += '<i class="' + (i < done ? 'is-ok' : i === done ? 'is-now' : '') + '"></i>';
        var opts = step.chars.map(function (k, n) {
            return '<button class="wh-opt" data-k="' + k + '">' +
                '<span class="wh-opt-key" aria-hidden="true">' + (n + 1) + '</span>' +
                '<span>' + esc(q.opts[k].t) + '</span></button>';
        }).join('');
        screen(
            '<div class="qz-osd"><span>' + two(done + 1) + ' / ' + two(total) + '</span></div>' +
            '<div class="qz-track">' + track + '</div>' +
            '<div class="wh-head">' +
              '<h1 class="wh-q">' + esc(q.q) + '</h1>' +
            '</div>' +
            '<div class="wh-opts" id="whOpts">' + opts + '</div>'
        );
        document.getElementById('whOpts').addEventListener('click', function (e) {
            var b = e.target.closest('.wh-opt');
            if (b && !sameSpot(e)) choose(b.getAttribute('data-k'));
        });
        window.scrollTo(0, 0);
    }

    function choose(k) {
        if (locked || !step || step.chars.indexOf(k) < 0 || Date.now() - shownAt < 350) return;
        locked = true;
        var box = document.getElementById('whOpts');
        box.classList.add('is-done');
        Array.prototype.forEach.call(box.children, function (b) {
            b.disabled = true;
            if (b.getAttribute('data-k') === k) b.classList.add('is-picked');
        });
        game.pick(k);
        given.push(k);
        keepRun();
        setTimeout(nextStep, 340);
    }

    // ─── результат ───
    // old – прошлый результат из памяти браузера: показываем его как есть, в статистику он второй раз не уходит
    function showResult(old) {
        if (old) { game = { done: true }; step = null; }
        var res = old ? old.res : game.result(), picks = old ? old.picks : game.picks();
        if (!old) { keep(res, picks); dropRun(); }
        lastShown = { res: res, picks: picks };
        view = function () { showResult(lastShown); };
        var me = res.winner, c = D.cast[me];
        var seen = {};
        var log = picks.map(function (p) {
            var q = D.questions[p.q], o = q.opts[p.k], mine = p.k === me;
            if (mine) seen[p.q] = true;
            return '<li class="' + (mine ? 'is-me' : '') + '">' +
                '<img src="' + esc(D.cast[p.k].img) + '" alt="" width="44" height="54">' +
                '<div><p class="wh-log-q">' + esc(q.q) + '<b>' + esc(D.cast[p.k].name) + '</b></p>' +
                '<p class="wh-log-t">' + esc(mine && o.r ? o.r : o.t) + '</p></div></li>';
        }).join('');
        var more = D.questions.map(function (q, qi) {
            var o = q.opts[me];
            if (!o || seen[qi]) return '';
            return '<div><dt>' + esc(q.q) + '</dt><dd>' + esc(o.r || o.t) + '</dd></div>';
        }).join('');
        var near = (res.near || []).map(function (k) { return D.cast[k]; });
        // расклад: те же три черты, что и на картинке (в чём человек совпал с героем)
        var chips = traitsFor(me, res.profile).map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('');
        var arch = D.arch && D.arch[me];

        screen(
            '<div class="wh-res">' +
              '<div class="wh-card">' +
                '<img id="whShot" src="' + esc(c.img) + '" alt="' + esc(c.full) + '" width="1080" height="1350">' +
                '<p class="wh-card-hint" id="whHint">' + L('Зажми картинку, чтобы сохранить') + '</p>' +
              '</div>' +
              '<div>' +
                '<p class="wh-label">' + L('Кто ты из русской тоски') + '</p>' +
                '<h1 class="wh-name">' + esc(c.name) + '</h1>' +
                '<p class="wh-full">' + esc(c.full) + (arch ? '<span>' + esc(arch) + '</span>' : '') + '</p>' +
                (chips ? '<ul class="wh-chips">' + chips + '</ul>' : '') +
                '<div class="wh-actions">' +
                  '<button class="qz-btn" id="whSave">' + L('Сохранить картинкой') + ICON.save + '</button>' +
                  '<button class="qz-link wh-again" id="whAgain">' + L('Ещё раз') + '</button>' +
                  (c.page ? '<a class="qz-link" href="' + esc(c.page) + '">' + L('К персонажу') + '</a>' : '') +
                '</div>' +
                '<h2 class="wh-h">' + L('Твои ответы') + '</h2>' +
                '<ol class="wh-log">' + log + '</ol>' +
                (near.length ? '<p class="wh-second">' + near.map(function (n) { return '<img src="' + esc(n.img) + '" alt="" width="44" height="54">'; }).join('') +
                    '<span>' + L('Рядом: ') + near.map(function (n) { return esc(n.name); }).join(', ') + '</span></p>' : '') +
                (more ? '<h2 class="wh-h">' + esc(c.name) + L(', остальное') + '</h2><dl class="wh-more">' + more + '</dl>' : '') +
              '</div>' +
            '</div>'
        );
        document.getElementById('whAgain').addEventListener('click', start);
        var saveBtn = document.getElementById('whSave');
        saveBtn.addEventListener('click', save);
        saveBtn.disabled = true;   // пока картинка рисуется
        window.scrollTo(0, 0);
        game.done = true;

        // картинку рисуем сразу: телефон отдаёт "поделиться" только прямо из нажатия, ждать там нельзя
        var mine = picks.filter(function (p) { return p.k === me; });
        var run = game;
        if (shot) { try { URL.revokeObjectURL(shot.url); } catch (e) {} shot = null; }
        drawShot(me, mine, res.profile).then(function (blob) {
            if (!blob || game !== run) return;
            shot = { blob: blob, url: URL.createObjectURL(blob), name: 'russkaya-toska-' + me + '.png' };
            var img = document.getElementById('whShot');
            if (img) img.src = shot.url;
            saveBtn.disabled = false;
        }).catch(function () { saveBtn.hidden = true; });   // картинка не получилась: кнопку убираем, а не оставляем мёртвой
        if (!old) statSend(me, res.near[0], picks.length);
    }

    function save() {
        if (!shot) return;
        var file = null;
        try { file = new File([shot.blob], shot.name, { type: 'image/png' }); } catch (e) {}
        var touch = window.matchMedia('(pointer: coarse)').matches;
        if (touch && file && navigator.canShare && navigator.canShare({ files: [file] })) {
            // в меню "поделиться" не всегда есть "сохранить": подсказка "зажми картинку" остаётся запасным путём
            document.getElementById('whHint').classList.add('is-on');
            navigator.share({ files: [file] }).catch(function () {});
            return;
        }
        var a = document.createElement('a');
        a.href = shot.url; a.download = shot.name;
        document.body.appendChild(a); a.click(); a.remove();
        // во встроенных браузерах (телеграм и т.п.) скачивание молча не срабатывает: подсказка под картинкой
        if (touch) document.getElementById('whHint').classList.add('is-on');
    }

    // ─── картинка результата, 1080×1350 ───
    function loadImg(src) {
        return new Promise(function (ok, no) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = no; i.src = src; });
    }
    function wrap(ctx, text, maxW, maxLines) {
        var lines = [], cur = '';
        String(text).split(/\s+/).filter(Boolean).forEach(function (w) {
            var next = cur ? cur + ' ' + w : w;
            if (cur && ctx.measureText(next).width > maxW) { lines.push(cur); cur = w; } else cur = next;
        });
        if (cur) lines.push(cur);
        if (lines.length > maxLines) {
            lines = lines.slice(0, maxLines);
            var last = lines[maxLines - 1];
            while (last && ctx.measureText(last + '…').width > maxW) last = last.replace(/\s*\S+$/, '');
            lines[maxLines - 1] = last + '…';
        }
        return lines;
    }
    function spaced(ctx, text, x, y, gap) {
        Array.from(text).forEach(function (ch) { ctx.fillText(ch, x, y); x += ctx.measureText(ch).width + gap; });
        return x;
    }
    /* Какой ты, раз вышел этот герой: до трёх черт, в которых человек и герой совпали.
       Слова простые, одним словом; род по герою ("как Стася: прямая"). Оси и числа берутся из who-data.js. */
    var TRAIT = {   // ось: [как у героя с плюсом, как у героя с минусом], в каждом [он, она]
        loud:  [['шумный', 'шумная'],               ['тихий', 'тихая']],
        duty:  [['ответственный', 'ответственная'], ['беспечный', 'беспечная']],
        hard:  [['жёсткий', 'жёсткая'],             ['мягкий', 'мягкая']],
        mask:  [['скрытный', 'скрытная'],           ['прямой', 'прямая']],
        order: [['собранный', 'собранная'],         ['хаотичный', 'хаотичная']],
        art:   [['творческий', 'творческая'],       ['практичный', 'практичная']],
        hope:  [['оптимист', 'оптимистка'],         ['пессимист', 'пессимистка']]
    };
    var SHE = { stasya: 1, dana: 1, vika: 1 };
    function traitsFor(me, profile) {
        var z = D.model.z[me], pv = null;
        if (profile) { pv = {}; profile.forEach(function (p) { pv[p.id] = p.v; }); }
        var list = D.model.axes.map(function (a, i) { return { a: a, z: z[i], v: pv ? (pv[a.id] || 0) : z[i] }; })
            .filter(function (x) { return Math.abs(x.z) > 0.3; });
        var both = list.filter(function (x) { return x.z * x.v > 0; })
            .sort(function (p, q) { return Math.abs(q.z * q.v) - Math.abs(p.z * p.v); });
        // совпало меньше трёх: добираем самым заметным у героя, но не тем, где человек ответил наоборот
        var rest = list.filter(function (x) { return both.indexOf(x) < 0 && x.z * x.v > -0.05; })
            .sort(function (p, q) { return Math.abs(q.z) - Math.abs(p.z); });
        var top = both.concat(rest).slice(0, 3);
        if (!top.length) top = list.slice().sort(function (p, q) { return Math.abs(q.z) - Math.abs(p.z); }).slice(0, 3);
        return top.map(function (x) {
            var w = TRAIT[x.a.id];
            return w ? w[x.z > 0 ? 0 : 1][SHE[me] ? 1 : 0] : (x.z > 0 ? x.a.a : x.a.b);
        });
    }
    function drawShot(me, mine, profile) {
        var c0 = D.cast[me], W = 1080, H = 1350, PAD = 64;
        var FD = "'Dela Gothic One', sans-serif", FH = "'Unbounded', sans-serif",
            FB = "'Yanone Kaffeesatz', sans-serif", FP = "'Press Start 2P', monospace";
        var name = String(L(c0.name)).toUpperCase();
        var traits = traitsFor(me, profile).map(L);
        var like = (en() ? 'YOU, LIKE ' : 'ТЫ, КАК ') + name + ':';
        var full = String(L(c0.full)), head = L('КТО ТЫ ИЗ РУССКОЙ ТОСКИ'), brand = L('РУССКАЯ ТОСКА');

        var fonts = Promise.resolve();
        if (document.fonts && document.fonts.load) {
            fonts = Promise.race([
                Promise.all([
                    document.fonts.load("160px " + FD, name + brand),
                    document.fonts.load("700 22px " + FH, head + like),
                    document.fonts.load("400 22px " + FH, full + SHARE_LINK),
                    document.fonts.load("400 44px " + FB, traits.join('')),
                    document.fonts.load("26px " + FP, 'REC 25.12.2026')
                ]),
                new Promise(function (ok) { setTimeout(ok, 3500); })
            ]).catch(function () {});
        }
        return Promise.all([loadImg(c0.img), fonts]).then(function (r) {
            var img = r[0];
            var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
            var c = cv.getContext('2d');
            c.fillStyle = '#0a0a0a'; c.fillRect(0, 0, W, H);
            var k = Math.max(W / img.width, H / img.height), ih = img.height * k, iw = img.width * k;
            c.drawImage(img, (W - iw) / 2, -(ih - H) * 0.18, iw, ih);

            // полоса сбоя трекинга и строки развёртки, как на кассете
            c.drawImage(cv, 0, 176, W, 22, 22, 176, W, 22);
            c.drawImage(cv, 0, 198, W, 6, -14, 198, W, 6);
            var g = c.createLinearGradient(0, 0, 0, H);
            g.addColorStop(0, 'rgba(10,10,10,0.5)'); g.addColorStop(0.16, 'rgba(10,10,10,0)');
            g.addColorStop(0.4, 'rgba(10,10,10,0)'); g.addColorStop(0.6, 'rgba(10,10,10,0.8)');
            g.addColorStop(0.74, 'rgba(10,10,10,0.96)'); g.addColorStop(1, '#0a0a0a');
            c.fillStyle = g; c.fillRect(0, 0, W, H);
            c.fillStyle = 'rgba(0,0,0,0.2)';
            for (var y = 0; y < H; y += 4) c.fillRect(0, y, W, 1);
            for (var n = 0; n < 7000; n++) {
                c.fillStyle = 'rgba(255,255,255,' + (0.02 + Math.random() * 0.05) + ')';
                c.fillRect(Math.random() * W, Math.random() * H, 2, 2);
            }

            // REC и дата
            c.textBaseline = 'alphabetic'; c.textAlign = 'left';
            c.fillStyle = '#ff2d6b'; c.beginPath(); c.arc(PAD + 13, 86, 13, 0, Math.PI * 2); c.fill();
            c.fillStyle = '#e8e4df'; c.font = '26px ' + FP; c.fillText('REC', PAD + 42, 99);
            c.textAlign = 'right'; c.fillText('25.12.2026', W - PAD, 99); c.textAlign = 'left';

            // текстовый блок собираем снизу: сначала меряем, потом рисуем
            var size = 176;
            do { size -= 4; c.font = size + 'px ' + FD; } while (c.measureText(name).width > W - PAD * 2 && size > 60);
            var LH = 70;   // строка черты
            var hRows = 40 + traits.length * LH;
            var total = 24 + 22 + size * 0.86 + 58 + 40 + hRows;
            var y0 = H - 124 - total;

            c.fillStyle = '#b8f227'; c.font = '700 22px ' + FH;
            spaced(c, head, PAD, y0 + 24, 5);
            var yn = y0 + 24 + 22 + size * 0.86;
            c.font = size + 'px ' + FD;
            c.fillStyle = '#ff2d6b'; c.fillText(name, PAD + 6, yn + 6);
            c.fillStyle = '#e8e4df'; c.fillText(name, PAD, yn);
            c.fillStyle = '#888'; c.font = '400 22px ' + FH;
            spaced(c, full.toUpperCase(), PAD, yn + 58, 4);

            // какой ты: подпись и до трёх черт, каждая своей строкой
            var yr = yn + 58 + 40;
            c.fillStyle = '#b8f227'; c.font = '700 17px ' + FH;
            spaced(c, like, PAD, yr + 22, 2.5);
            traits.forEach(function (t, i) {
                var yy = yr + 40 + (i + 1) * LH - 14;
                c.fillStyle = '#ff2d6b'; c.fillRect(PAD, yy - 30, 14, 14);
                c.fillStyle = '#e8e4df'; c.font = '400 62px ' + FB;
                c.fillText(t, PAD + 34, yy);
            });

            c.fillStyle = 'rgba(232,228,223,0.2)'; c.fillRect(PAD, H - 108, W - PAD * 2, 1);
            c.fillStyle = '#b8f227'; c.font = '26px ' + FD; c.fillText(brand, PAD, H - 58);
            c.fillStyle = '#888'; c.font = '400 19px ' + FH; c.textAlign = 'right';
            c.fillText(SHARE_LINK, W - PAD, H - 60);

            return new Promise(function (ok) { cv.toBlob(ok, 'image/png'); });
        });
    }

    /* ─── статистика: кто выпал ───
       Уходит одна строчка в таблицу автора: кто выпал, кто второй, сколько было вопросов,
       проходили ли раньше с этого устройства. Ответы и что-либо о человеке не уходят.
       Один раз на прохождение. С localhost и с диска не отправляется, только с ?stat-test в адресе. */
    function statSend(who, second, n) {
        if (!STAT_URL) return;
        var local = !/^https?:$/.test(location.protocol) || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
        if (local && !/[?&]stat-test\b/.test(location.search)) return;
        var repeat = false;
        try { repeat = localStorage.getItem('rt-who-done') === '1'; localStorage.setItem('rt-who-done', '1'); } catch (e) {}
        try {
            fetch(STAT_URL, { method: 'POST', mode: 'no-cors', keepalive: true,
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({ who: who, second: second || '', n: n, repeat: repeat }) }).catch(function () {});
        } catch (e) {}
    }

    // клавиши: 1-5 выбрать
    document.addEventListener('keydown', function (e) {
        if (!game || game.done || !step || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.key >= '1' && e.key <= '9') {
            var k = step.chars[+e.key - 1];
            if (k) { e.preventDefault(); choose(k); }
        }
    });

    var back = reloaded() ? savedRun() : null;
    if (back) resume(back); else showStart();

    // для проверки на localhost: who.html?show=anton сразу открывает результат
    var m = /[?&]show=(\w+)/.exec(location.search);
    if (m && D.cast[m[1]] && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
        game = E.create(D);
        var s;
        while ((s = game.next())) game.pick(s.chars.indexOf(m[1]) >= 0 ? m[1] : s.chars[0]);
        step = null;
        showResult();
    }
})();
