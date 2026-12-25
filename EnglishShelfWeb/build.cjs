const fs = require('node:fs');
const read = path => fs.readFileSync(path, 'utf8');
const { version } = require('./package.json');
for (const doc of ['README.md', '使用说明.md']) {
  const text = read(doc);
  const updated = text.replace(/^\*\*v\d+\.\d+\.\d+\*\*/m, '**v'+version+'**');
  if (text !== updated) fs.writeFileSync(doc, updated);
}
const file = '英语书架.html';
const template = read(file).split('<style>')[0]+'<style>';
const shell = read(file).split('</style>')[1].split('</script><script>')[0];
const scripts = ['core.js','storage.js','library.js','practice.js','player.js','learning.js','discovery.js','challenges.js','analysis-export.js','word-card.js','points.js','backup.js','updates.js','app.js'].map(path => read(path).replaceAll('__VERSION__', version)).join('</script><script>\n');
const html = template + '/* shelf-theme */' + '\n'+read('shelf.css')+'</style>'+shell+'</script><script>\n'+scripts+'</script></body></html>\n';
const worker = read('sw.js').replace(/^const BUILD = .*;/, "const BUILD = '__BUILD__';");
const hash = require('node:crypto').createHash('sha256').update(html).update(worker);
for (const asset of ['manifest.webmanifest','icon-192.png','icon-512.png','apple-touch-icon.png'])
  hash.update(fs.readFileSync(asset));
const build = hash.digest('hex').slice(0,12);
fs.writeFileSync(file, html.replace("const BUILD = '__BUILD__';", "const BUILD = '"+build+"';"));
fs.writeFileSync('sw.js', worker.replace('__BUILD__',build));
