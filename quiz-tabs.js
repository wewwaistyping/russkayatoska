/* Переключатель квизов. Ставит строку со всеми квизами над разделом .qz на каждой из их страниц.
   Видна на стартовом экране и на результате (.page-title, .qz-end, .wh-res), на вопросах убрана.
   Новый квиз: добавить строку в LIST и подключить этот файл с quiz-tabs.css на его странице. */
(function () {
    'use strict';
    var LIST = [
        { href: 'quiz.html', name: 'Угадай, чьё',             short: 'Угадай, чьё', en: 'Guess whose',                    enShort: 'Guess whose' },
        { href: 'who.html',  name: 'Кто ты из русской тоски', short: 'Кто ты',      en: 'Who are you in Russkaya Toska',  enShort: 'Who are you' },
        { href: 'lore.html', name: 'Насколько ты местный',    short: 'По лору',     en: 'How local are you',              enShort: 'Lore' }
    ];
    var LG = window.RT_LANG;
    function isEn() { return !!LG && LG.get() === 'en'; }
    var box = document.querySelector('main .qz');
    if (!box) return;
    // GitHub Pages отдаёт страницу и по адресу без .html: сравниваем без расширения
    function bare(u) { return String(u).toLowerCase().replace(/\.html$/, ''); }
    var here = bare(location.pathname.split('/').pop() || 'index.html');
    var nav = document.createElement('nav');
    nav.className = 'qzt';
    function draw() {
        var en = isEn();
        nav.setAttribute('aria-label', en ? 'Quizzes' : 'Квизы');
        nav.innerHTML = LIST.map(function (q, n) {
            return '<a href="' + q.href + '"' + (bare(q.href) === here ? ' aria-current="page"' : '') + '>' +
                '<i aria-hidden="true">0' + (n + 1) + '</i>' +
                '<span class="qzt-full">' + (en ? q.en : q.name) + '</span><span class="qzt-short">' + (en ? q.enShort : q.short) + '</span></a>';
        }).join('');
    }
    draw();
    if (LG) LG.on(draw);
    box.parentNode.insertBefore(nav, box);

    // строка видна на старте и на результате; пока идут вопросы, она убрана
    function sync() { nav.classList.toggle('is-mid', !!box.firstElementChild && !box.querySelector('.page-title, .qz-end, .wh-res')); }
    if (window.MutationObserver) new MutationObserver(sync).observe(box, { childList: true, subtree: true });
    sync();
})();
