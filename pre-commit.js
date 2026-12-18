// Pre-commit check: node --check для всех JS-файлов проекта
// Запускается автоматически через .git/hooks/pre-commit или вручную: node pre-commit.js
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = process.cwd();
const jsFiles = [];

function walk(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.name === 'node_modules' || entry.name === '.git') continue;
    if (entry.isDirectory()) walk(full);
    else if (entry.name.endsWith('.js')) jsFiles.push(full);
  }
}

walk(root);

let failed = 0;
for (const file of jsFiles) {
  try {
    execFileSync('node', ['--check', file], { encoding: 'utf8', stdio: 'pipe' });
  } catch (e) {
    console.error('SYNTAX ERROR in ' + file);
    console.error((e.stderr || '').trim());
    failed++;
  }
}

if (failed > 0) {
  console.error('\n' + failed + ' JS-файл(ов) с ошибками синтаксиса. Коммит отменён.');
  process.exit(1);
}
console.log('Все ' + jsFiles.length + ' JS-файлов прошли проверку синтаксиса.');
