/* Механика теста "Кто ты из русской тоски". Один и тот же файл работает на странице и в сборке (проверка баланса).
   Круг = каждый герой показан ровно один раз, группами по D.per. Кругов D.laps.
   Подсчёт: выбранная строчка даёт очки не только своему герою, но и тем, кто похож на него по характеру
   (таблица D.model.M собрана в build_who.js из осей характера). Побеждает тот, у кого сумма больше. */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.RT_WHO_ENGINE = factory();
})(this, function () {
    'use strict';

    function shuffle(a, rnd) {
        a = a.slice();
        for (var i = a.length - 1; i > 0; i--) {
            var j = Math.floor(rnd() * (i + 1));
            var t = a[i]; a[i] = a[j]; a[j] = t;
        }
        return a;
    }

    // похожие по звучанию варианты не встают на один экран: q.apart = [{ max, ks }]
    function fits(q, g, k) {
        return (q.apart || []).every(function (r) {
            return r.ks.indexOf(k) < 0 || g.filter(function (x) { return r.ks.indexOf(x) >= 0; }).length < r.max;
        });
    }

    // раскладывает героев по выбранным вопросам (в каждом не больше per), чтобы у каждого в его вопросе была строчка
    function assign(D, keys, qs, per, rnd) {
        var can = {};
        keys.forEach(function (k) { can[k] = qs.filter(function (qi) { return D.questions[qi].opts[k]; }); });
        var order = shuffle(keys, rnd).sort(function (a, b) { return can[a].length - can[b].length; });
        var groups = {}; qs.forEach(function (qi) { groups[qi] = []; });
        function go(i) {
            if (i === order.length) return true;
            var k = order[i], opts = shuffle(can[k], rnd);
            for (var n = 0; n < opts.length; n++) {
                var g = groups[opts[n]];
                if (g.length < per && fits(D.questions[opts[n]], g, k)) { g.push(k); if (go(i + 1)) return true; g.pop(); }
            }
            return false;
        }
        if (!go(0)) return null;
        return qs.map(function (qi) { return { q: qi, chars: shuffle(groups[qi], rnd) }; });
    }

    // план на все круги сразу: вопросы не повторяются
    function plan(D, rnd) {
        var keys = Object.keys(D.cast), per = D.per, n = Math.ceil(keys.length / per);
        var all = D.questions.map(function (q, i) { return i; });
        for (var attempt = 0; attempt < 600; attempt++) {
            var used = {}, steps = [], ok = true;
            for (var l = 0; l < D.laps && ok; l++) {
                var lap = null;
                for (var t = 0; t < 40 && !lap; t++) {
                    var free = shuffle(all.filter(function (qi) { return !used[qi]; }), rnd);
                    // первым берём вопрос героя, у которого свободных вопросов меньше всего
                    var tight = null, least = 1e9;
                    shuffle(keys, rnd).forEach(function (k) {
                        var c = free.filter(function (qi) { return D.questions[qi].opts[k]; }).length;
                        if (c < least) { least = c; tight = k; }
                    });
                    if (!least) break;
                    var first = free.filter(function (qi) { return D.questions[qi].opts[tight]; })[0];
                    var qs = [first].concat(free.filter(function (qi) { return qi !== first; }).slice(0, n - 1));
                    lap = assign(D, keys, qs, per, rnd);
                }
                if (!lap) ok = false;
                else lap.forEach(function (s) { used[s.q] = true; steps.push(s); });
            }
            if (ok) return steps;
        }
        return null;
    }

    function create(D, rnd) {
        rnd = rnd || Math.random;
        var keys = Object.keys(D.cast), M = D.model;
        var queue = plan(D, rnd) || [];
        var base = queue.length;
        var S = { picks: [], score: {}, last: {} };
        keys.forEach(function (k) { S.score[k] = (M.lean && M.lean[k]) || 0; S.last[k] = -1; });

        return {
            total: function () { return base; },
            next: function () { return queue[0] || null; },
            pick: function (k) {
                var step = queue.shift();
                keys.forEach(function (y) { S.score[y] += M.M[k][y]; });
                S.last[k] = S.picks.length;
                S.picks.push({ q: step.q, k: k });
            },
            picks: function () { return S.picks.slice(); },
            result: function () {
                var order = keys.slice().sort(function (a, b) {
                    return (S.score[b] - S.score[a]) || (S.last[b] - S.last[a]);
                });
                // расклад по осям: среднее по героям, чьи строчки выбраны
                var n = S.picks.length || 1;
                var profile = M.axes.map(function (ax, i) {
                    var v = 0;
                    S.picks.forEach(function (p) { v += M.z[p.k][i]; });
                    return { id: ax.id, v: v / n };
                });
                return { winner: order[0], near: order.slice(1, 3), order: order, profile: profile };
            }
        };
    }

    return { create: create, plan: plan };
});
