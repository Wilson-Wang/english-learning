const fs = require('node:fs');
const read = path => fs.readFileSync(path, 'utf8');
const file = '英语书架.html';
const template = read(file).split('/* shelf-theme */')[0].split('</style>')[0];
const shell = read(file).split('</style>')[1].split('</script><script>')[0];
const reader = JSON.stringify(read('reader.html')).replaceAll('<', '\\u003c');
const scripts = ['core.js','storage.js','practice.js','updates.js','app.js'].map(read).join('</script><script>\n');
const html = template + '/* shelf-theme */' + '\n'+read('shelf.css')+'</style>'+shell+'</script><script>\n'+'const readerHTML = '+reader+';\n'+scripts+'</script></body></html>\n';
const worker = read('sw.js').replace(/^const BUILD = .*;/, "const BUILD = '__BUILD__';");
const hash = require('node:crypto').createHash('sha256').update(html).update(worker);
for (const asset of ['manifest.webmanifest','icon-192.png','icon-512.png','apple-touch-icon.png'])
  hash.update(fs.readFileSync(asset));
const build = hash.digest('hex').slice(0,12);
fs.writeFileSync(file, html.replace("const BUILD = '__BUILD__';", "const BUILD = '"+build+"';"));
fs.writeFileSync('sw.js', worker.replace('__BUILD__',build));
