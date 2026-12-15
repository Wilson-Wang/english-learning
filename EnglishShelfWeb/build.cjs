const fs = require('node:fs');
const read = path => fs.readFileSync(path, 'utf8');
const file = '英语书架.html';
const template = read(file).split('/* shelf-theme */')[0].split('</style>')[0];
const shell = read(file).split('</style>')[1].split('</script><script>')[0];
const reader = JSON.stringify(read('reader.html')).replaceAll('<', '\\u003c');
const scripts = ['core.js','storage.js','app.js'].map(read).join('</script><script>\n');
fs.writeFileSync(file, template + '/* shelf-theme */' + '\n'+read('shelf.css')+'</style>'+shell+'</script><script>\n'+'const readerHTML = '+reader+';\n'+scripts+'</script></body></html>\n');
