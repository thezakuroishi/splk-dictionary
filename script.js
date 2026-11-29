const form = document.getElementById('searchForm');
const query = document.getElementById('query');
const results = document.getElementById('results');
const status = document.getElementById('status');
const searchTab = document.getElementById('searchTab');
const listTab = document.getElementById('listTab');

let terms = [];
let mode = 'search';

// 検索文字の統一
function normalize(s) {
    return String(s ?? '')
        .normalize('NFKC')
        .toLocaleLowerCase('ja')
        .replace(/[\u30a1-\u30f6]/g, c =>
            String.fromCharCode(c.charCodeAt(0) - 96))
        .replace(/\s+/g, ' ')
        .trim();
}

// 五十音順の並び替え
function sortTerms(arr) {
    return [...arr].sort((a, b) =>
        normalize(a.reading || a.name)
        .localeCompare(
            normalize(b.reading || b.name), 'ja'
        )
    );
}

// 説明文の整形
function descriptionText(content) {
    return Array.isArray(content)
        ? content.join('\n\n')
        : String(content ?? '');
}

// 文章の表示と改行処理
function textElement(tag, content, cls) {
    const e = document.createElement(tag);

    if (cls) e.className = cls;

    const lines = descriptionText(content)
        .replace(/\r\n?/g, '\n')
        .replace(/\\n/g, '\n')
        .split('\n');

    lines.forEach((line, i) => {
        if (i > 0) {
            e.appendChild(document.createElement('br'));
        }

        e.appendChild(document.createTextNode(line));
    });

    return e;
}

// プロフィール表の作成
function makeProfile(profile) {
    const table = document.createElement('table');
    table.className = 'profile';

    const tbody = document.createElement('tbody');

    for (const [key, value] of Object.entries(profile)) {
        const row = document.createElement('tr');
        const th = textElement('th', key);
        const td = formattedTextElement('td', value);

        th.scope = 'row';

        row.append(th, td);
        tbody.append(row);
    }

    table.append(tbody);

    return table;
}

// 用語の表示
// 説明文の文字装飾
// 安全な文字装飾（HTMLを直接実行しない）
function formattedTextElement(tag, content, cls) {
    const root = document.createElement(tag);
    if (cls) root.className = cls;
    const source = descriptionText(content)
        .replace(/\r\n?/g, '\n').replace(/\\n/g, '\n');

    const colors = {
        red:'#c62828', blue:'#1565c0', green:'#2e7d32',
        orange:'#a64b00', purple:'#7b1fa2', pink:'#c2185b',
        gray:'#666666', black:'#000000', white:'#ffffff',
        yellow:'#ffeb3b', gold:'#a67c00'
    };
    const sizes = {
        small:'0.85em', normal:'1em', large:'1.25em', xlarge:'1.5em'
    };
    const colorValue = v => {
        v = String(v || '').toLowerCase();
        return /^#[0-9a-f]{6}$/.test(v) ? v :
            Object.hasOwn(colors, v) ? colors[v] : null;
    };
    const stack = [{node:root, close:null}];
    const current = () => stack[stack.length-1].node;
    const literal = t => current().append(document.createTextNode(t));
    const tokens = /(\n|\*\*|~~|\*|\[(?:\/?[a-z]+)(?:=[^\]\n]*)?\])/gi;
    let pos = 0;

    for (const m of source.matchAll(tokens)) {
        literal(source.slice(pos, m.index));
        const raw = m[0];
        const low = raw.toLowerCase();
        pos = m.index + raw.length;

        if (raw === '\n') {
            current().append(document.createElement('br'));
            continue;
        }
        if (stack.length > 1 && low === stack.at(-1).close) {
            stack.pop();
            continue;
        }

        let node = null, close = null;
        const markdown = {'**':'strong', '*':'em', '~~':'del'};
        if (markdown[raw]) {
            node = document.createElement(markdown[raw]);
            close = raw;
        } else {
            const b = /^\[([a-z]+)(?:=([^\]]*))?\]$/i.exec(raw);
            if (b) {
                const name = b[1].toLowerCase(), value = b[2];
                const simple = {
                    b:'strong', i:'em', u:'u', s:'del',
                    mark:'mark', sup:'sup', sub:'sub', code:'code'
                };
                if (Object.hasOwn(simple, name) && value === undefined) {
                    node = document.createElement(simple[name]);
                } else if (name === 'color' && colorValue(value)) {
                    node = document.createElement('span');
                    node.style.color = colorValue(value);
                } else if (name === 'bg' && colorValue(value)) {
                    node = document.createElement('span');
                    node.style.backgroundColor = colorValue(value);
                } else if (name === 'size' && value &&
                           Object.hasOwn(sizes, value.toLowerCase())) {
                    node = document.createElement('span');
                    node.style.fontSize = sizes[value.toLowerCase()];
                } else if (name === 'ruby' && value && value.length <= 100) {
                    node = document.createElement('ruby');
                    node.dataset.reading = value;
                }
                close = `[/${name}]`;
            }
        }
        if (!node || stack.length >= 20 ||
            !source.toLowerCase().includes(close, pos)) {
            literal(raw);
            continue;
        }
        current().append(node);
        stack.push({node, close});
    }
    literal(source.slice(pos));
    root.querySelectorAll('ruby[data-reading]').forEach(ruby => {
        const rt = document.createElement('rt');
        rt.textContent = ruby.dataset.reading;
        ruby.removeAttribute('data-reading');
        ruby.append(rt);
    });
    return root;
}

// 装飾記号を除いた検索用テキスト
function searchableText(content) {
    const node = formattedTextElement('div', content);
    node.querySelectorAll('br').forEach(br => br.replaceWith('\n'));
    node.querySelectorAll('rt').forEach(rt => rt.remove());
    return node.textContent;
}

function makeEntry(t) {
    const article = document.createElement('article');
    article.className = 'entry';

    // 用語名
    article.append(textElement('h2', t.name));

    // 読み仮名・カテゴリ
    article.append(textElement(
        'small',
        [t.reading, t.category]
            .filter(Boolean)
            .join(' ・ ')
    ));

    // プロフィール
    if (
        t.profile &&
        typeof t.profile === 'object' &&
        !Array.isArray(t.profile) &&
        Object.keys(t.profile).length > 0
    ) {
        article.append(makeProfile(t.profile));
    }

// 説明文
if (t.description) {
    article.append(
        formattedTextElement('p', t.description)
    );
}
// 独自解釈
if (t.interpretation) {
    article.append(formattedTextElement(
        'p',
        '独自解釈：' +
            descriptionText(t.interpretation),
        'interpretation'
    ));
}

    return article;
}

// 五十音順の分類
function kanaGroup(reading) {
    const kana = normalize(reading)
        .normalize('NFD')
        .charAt(0);

    const groups = [
        ['あ行', 'ぁ', 'お'],
        ['か行', 'か', 'こ'],
        ['さ行', 'さ', 'そ'],
        ['た行', 'た', 'と'],
        ['な行', 'な', 'の'],
        ['は行', 'は', 'ほ'],
        ['ま行', 'ま', 'も'],
        ['や行', 'ゃ', 'よ'],
        ['ら行', 'ら', 'ろ'],
        ['わ行', 'ゎ', 'ん']
    ];

    for (const [name, start, end] of groups) {
        if (kana >= start && kana <= end) {
            return name;
        }
    }

    return 'その他';
}

// 検索結果と一覧の表示
function render() {
    // URLから表示するページを判定
    const params = new URLSearchParams(location.search);
    const entryId = params.get('id');

    // 個別ページ
    if (entryId !== null) {
        results.replaceChildren();

        searchTab.classList.remove('active');
        listTab.classList.remove('active');

        const entry = terms.find(t => t.id === entryId);

        if (entry) {
            document.title = entry.name + ' | スパリク辞典';
            status.textContent = '';

            results.append(makeEntry(entry));
        } else {
            document.title = '用語が見つかりません';
            status.textContent = '指定された用語が見つかりませんでした。';
        }

        const back = document.createElement('a');
        back.href = '?view=list';
        back.textContent = '← 五十音順一覧へ';
        results.append(back);

        return;
    }

    document.title = 'スパリク辞典';
    results.replaceChildren();

    searchTab.classList.toggle(
        'active', mode === 'search'
    );

    listTab.classList.toggle(
        'active', mode === 'list'
    );

    const words = normalize(query.value)
        .split(' ')
        .filter(Boolean);

    const matching = mode === 'list'
        ? sortTerms(terms)
        : sortTerms(terms.filter(t => {

            const target = normalize([
                t.name,
                t.reading,
                t.category,
                searchableText(t.description),
                searchableText(t.interpretation),
                ...Object.entries(t.profile || {}).flatMap(([key, value]) =>
                    [key, searchableText(value)]),
                ...(t.keywords || [])
            ].join(' '));

            return words.length &&
                words.every(w => target.includes(w));
        }));

    status.textContent = mode === 'search'
        ? (words.length
            ? `${matching.length}件ヒットしました`
            : '検索ワードを入力して「検索」を押してください。')
        : `全${matching.length}件`;

    if (mode === 'list') {
        let last = '';

        for (const t of matching) {
            const group = kanaGroup(
                t.reading || t.name
            );

            if (group !== last) {
                results.append(
                    textElement('h2', group, 'group')
                );

                last = group;
            }

                        // 五十音順一覧には用語名だけを表示
            const article = document.createElement('article');
            article.className = 'entry';

            const heading = document.createElement('h2');

            if (typeof t.id === 'string' && t.id.length > 0) {
                const link = document.createElement('a');

                link.href = '?id=' + encodeURIComponent(t.id);
                link.textContent = t.name;

                heading.append(link);
            } else {
                heading.textContent = t.name;
            }

            article.append(heading);
            results.append(article);
        }

    } else {
        for (const t of matching) {
            results.append(makeEntry(t));
        }
    }
}

// URLに合わせて表示を切り替える
function renderFromUrl() {
    const params = new URLSearchParams(location.search);

    mode = params.get('view') === 'list'
        ? 'list'
        : 'search';

    query.value = params.get('q') || '';

    render();
}

// 検索ボタン
form.addEventListener('submit', e => {
    e.preventDefault();

    const params = new URLSearchParams();
    params.set('view', 'search');

    if (query.value.trim()) {
        params.set('q', query.value.trim());
    }

    history.pushState(null, '', '?' + params.toString());

    renderFromUrl();
});

// 検索結果タブ
searchTab.addEventListener('click', () => {
    const params = new URLSearchParams();
    params.set('view', 'search');

    if (query.value.trim()) {
        params.set('q', query.value.trim());
    }

    history.pushState(null, '', '?' + params.toString());

    renderFromUrl();
});

// 五十音順一覧タブ
listTab.addEventListener('click', () => {
    history.pushState(null, '', '?view=list');

    renderFromUrl();
});

// ブラウザの「戻る」「進む」
window.addEventListener('popstate', renderFromUrl);

// JSONファイルの読み込み
fetch('terms.json', { cache: 'no-store' })
    .then(r => {
        if (!r.ok) {
            throw Error('HTTP ' + r.status);
        }

        return r.json();
    })
    .then(data => {
        if (!Array.isArray(data)) {
            throw Error('JSONは配列にしてください');
        }

        terms = data;

        renderFromUrl();
    })
    .catch(err => {
        status.textContent =
            '用語データを読み込めませんでした：'
            + err.message;

        console.error(err);
    });