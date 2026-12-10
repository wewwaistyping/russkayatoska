/* Язык тестов: тот же, что у всего сайта (кнопка EN в шапке, main.js, ключ rt-lang).
   RT_LANG.t(строка) отдаёт английский вариант из словаря window.RT_EN (quiz-en.js, who-en.js, lore-en.js
   и подписи интерфейса из самих тестов); строки, которой в словаре нет, не трогает.
   RT_LANG.on(fn) зовёт fn, когда язык переключили: тест перерисовывает экран, на котором стоит. */
(function () {
    'use strict';
    function get() {
        var l = document.documentElement.getAttribute('data-lang');
        if (!l) { try { l = localStorage.getItem('rt-lang'); } catch (e) {} }
        return l === 'en' ? 'en' : 'ru';
    }
    var subs = [], cur = get();
    if (window.MutationObserver) {
        new MutationObserver(function () {
            var l = get();
            if (l === cur) return;
            cur = l;
            subs.forEach(function (f) { try { f(l); } catch (e) {} });
        }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-lang'] });
    }
    window.RT_LANG = {
        get: get,
        on: function (f) { subs.push(f); },
        add: function (dict) { var d = window.RT_EN = window.RT_EN || {}; for (var k in dict) if (Object.prototype.hasOwnProperty.call(dict, k)) d[k] = dict[k]; },
        t: function (s) {
            if (s == null || get() !== 'en') return s;
            var d = window.RT_EN || {};
            return Object.prototype.hasOwnProperty.call(d, s) ? d[s] : s;
        }
    };
})();
