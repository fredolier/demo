// The static home page (web/home/): the mockup's texts, working links, a11y basics.
'use strict';
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..', '..', 'web', 'home');
const read = f => fs.readFileSync(path.join(dir, f), 'utf8');
const home = read('index.html'), about = read('a-propos.html');

for (const [name, html] of [['index', home], ['a-propos', about]]) {
  check(`${name}: lang`, /<html lang="fr">/.test(html));
  check(`${name}: viewport`, /name="viewport"/.test(html));
  check(`${name}: one h1`, (html.match(/<h1[ >]/g) || []).length === 1);
  check(`${name}: header DEMO`, />DEMO<\/a>/.test(html));
  check(`${name}: nav`, />Accueil<\/a>/.test(html) && />À propos<\/a>/.test(html));
  check(`${name}: footer`, html.includes('<footer>© 2026 Demo</footer>'));
  check(`${name}: skip link target`, html.includes('href="#contenu"') && html.includes('id="contenu"'));
  check(`${name}: no script`, !/<script/i.test(html));
  for (const m of html.matchAll(/href="([^"#][^"]*)"/g)) check(`${name}: link ${m[1]} exists`, fs.existsSync(path.join(dir, m[1])));
}
for (const t of ['Bienvenue sur Demo', 'Une page d’accueil simple.', '>Découvrir<', '<h2>Simple</h2>', '<h2>Rapide</h2>', '<h2>Claire</h2>'])
  check('home has ' + t, home.includes(t));
check('Découvrir targets an existing anchor', home.includes('href="#points"') && home.includes('id="points"'));
check('focus style exists', /:focus-visible/.test(read('home.css')));
