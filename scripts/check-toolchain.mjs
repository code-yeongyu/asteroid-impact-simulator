import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';

// Keep intentional violations outside the repository and its staged-file list.
const root = resolve(import.meta.dirname, '..');
const cwd = mkdtempSync(join(tmpdir(), 'toolchain-'));
function run(args, expectedStatus) {
  const result = Bun.spawnSync([process.execPath, ...args], { cwd });
  assert.equal(result.exitCode, expectedStatus, result.stderr.toString());
  return result.stdout.toString();
}

try {
  for (const file of ['bunfig.toml', 'tsconfig.json']) {
    copyFileSync(join(root, file), join(cwd, file));
  }
  symlinkSync(join(root, 'node_modules'), join(cwd, 'node_modules'), 'junction');
  for (const dir of ['src', 'scripts', 'public']) mkdirSync(join(cwd, dir));
  const browser = 'export const values = [window, document, Array, process, Bun, require, global];';
  for (const dir of ['src', 'scripts', 'public']) {
    writeFileSync(join(cwd, dir, 'globals.js'), browser);
  }
  writeFileSync(
    join(cwd, 'src', 'example.tsx'),
    `
import { useState, useEffect } from 'react';
export function Demo(a: string | null, _okay: string, unused: string) {
  if (a) useState(0);
  useEffect(() => { console.log(a); }, []);
  try { console.log(a); } catch (_okay) { console.log(a); }
  try { console.log(a); } catch (err) { console.log(a); }
  const x: any = a || 'fallback';
  return <div args={[]} rotation={3} color="blue" invalidprop={x}><img src="demo.jpg" />{[1].map((key) => <span>{key}</span>)}</div>;
}
`,
  );
  const files = JSON.parse(run(['lint', '--no-script', '--type-aware', '--format=json', '.'], 1));
  const reports = Object.fromEntries(
    files.map(({ filePath, messages }) => [basename(filePath), messages]),
  );
  assert.equal(files.length, 2, 'Only the two src fixtures should be linted');
  assert.deepEqual(
    reports['globals.js'].map(({ ruleId, message }) => [ruleId, message]),
    ['process', 'Bun', 'require', 'global'].map((name) => [
      'no-undef',
      `'${name}' is not defined.`,
    ]),
  );
  const diagnostics = reports['example.tsx'].map(({ ruleId, severity }) => [ruleId, severity]);
  assert.deepEqual(
    diagnostics.sort(),
    [
      ['@typescript-eslint/no-unused-vars', 2],
      ['@typescript-eslint/no-unused-vars', 2],
      ['@typescript-eslint/strict-boolean-expressions', 2],
      ['@typescript-eslint/strict-boolean-expressions', 2],
      ['@typescript-eslint/prefer-nullish-coalescing', 2],
      ['@typescript-eslint/no-explicit-any', 2],
      ['@typescript-eslint/no-unsafe-assignment', 2],
      ['react-hooks/rules-of-hooks', 2],
      ['react-hooks/exhaustive-deps', 1],
      ['react/no-unknown-property', 2],
      ['react/jsx-key', 2],
      ['jsx-a11y/alt-text', 2],
    ].sort(),
  );
  assert.ok(reports['example.tsx'].some(({ message }) => message.includes('invalidprop')));
  const path = join(cwd, 'src', 'format.js');
  writeFileSync(path, 'const example=x=>"hello"+x\r\n');
  run(['fmt', '--no-script', '--check', path], 1);
  run(['fmt', '--no-script', path], 0);
  assert.equal(await Bun.file(path).text(), "const example = (x) => 'hello' + x;\n");
  run(['fmt', '--no-script', '--check', path], 0);
  console.log('Toolchain: browser globals, typed lint, JSX, ignores and formatting passed.');
} finally {
  rmSync(cwd, { recursive: true, force: true });
}
