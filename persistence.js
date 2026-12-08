import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

export class InvalidPins extends Error {}
const validId = id => typeof id === 'string' && id.length > 0 && id.length <= 160 && id !== 'plugins';
function validateIds(ids) {
  if (!Array.isArray(ids) || ids.length > 256 || !ids.every(validId)) throw new InvalidPins('固定状态格式不正确');
  return [...new Set(ids)];
}
export function createPersistence(file) {
  let initialized = false;
  let unpinned = [];
  try {
    if (fs.statSync(file).size > 65536) throw new Error('固定状态文件过大');
    const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (saved.version !== 1) throw new Error('固定状态文件版本不兼容');
    unpinned = validateIds(saved.unpinned);
    initialized = true;
  } catch (error) { if (error.code !== 'ENOENT') throw error; }
  function snapshot() { return { initialized, unpinned: [...unpinned] }; }
  function update(changes) {
    if (!Array.isArray(changes) || changes.length > 256
      || !changes.every(item => item && validId(item.id) && typeof item.pinned === 'boolean')) {
      throw new InvalidPins('固定状态修改格式不正确');
    }
    const next = new Set(unpinned);
    for (const { id, pinned } of changes) pinned ? next.delete(id) : next.add(id);
    const values = validateIds([...next]);
    if (initialized && values.length === unpinned.length && values.every((id, i) => id === unpinned[i])) return snapshot();
    const contents = JSON.stringify({ version: 1, unpinned: values }, null, 2) + '\n';
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const temp = `${file}.${process.pid}.${randomUUID()}.tmp`;
    let descriptor;
    try {
      descriptor = fs.openSync(temp, 'wx', 0o600);
      fs.writeFileSync(descriptor, contents, 'utf8');
      fs.fsyncSync(descriptor);
      fs.closeSync(descriptor); descriptor = undefined;
      fs.renameSync(temp, file);
    } catch (error) {
      if (descriptor !== undefined) fs.closeSync(descriptor);
      try { fs.unlinkSync(temp); } catch {}
      throw error;
    }
    unpinned = values;
    initialized = true;
    return snapshot();
  }
  return { snapshot, update };
}
