/**
 * RhythmForge Pro — Google スプレッドシート保存用 Google Apps Script (GAS)
 *
 * 【セットアップ手順】
 * 1. Google スプレッドシートを新規作成
 * 2. メニュー「拡張機能」→「Apps Script」を開く
 * 3. 既存のコードをすべて削除し、このコードを貼り付けて保存（Ctrl+S / Cmd+S）
 * 4. 右上「デプロイ」→「新しいデプロイ」をクリック
 * 5. 種類で「ウェブアプリ」を選択
 *    - 実行するユーザー: 自分
 *    - アクセスできるユーザー: 全員
 * 6. 「デプロイ」を実行し、表示されたウェブアプリURL（.../exec）を
 *    RhythmForge Pro の「プリセット」→「GAS連携設定」に貼り付ける
 */

const SHEET_NAME = 'Presets';
const HEADERS = [
  'id',
  'deviceId',
  'name',
  'note',
  'tags',
  'bpm',
  'timeSig',
  'stateJson',
  'createdAt',
  'updatedAt',
  'deletedAt',
];
const MAX_PRESETS_PER_DEVICE = 200;
const ID_PATTERN = /^[a-zA-Z0-9_-]{4,80}$/;

function jsonResponse(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

function getOrCreateSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    sheet.setFrozenRows(1);
  } else if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function safeCellText(value, maxLen) {
  const str = String(value || '').trim().slice(0, maxLen);
  if (/^[=+\-@\t\r]/.test(str)) {
    return "'" + str;
  }
  return str;
}

function stripFormulaPrefix(value) {
  const str = String(value === null || value === undefined ? '' : value);
  if (str.startsWith("'") && /^'[=+\-@\t\r]/.test(str)) {
    return str.slice(1);
  }
  return str;
}

function isValidId(id) {
  return typeof id === 'string' && ID_PATTERN.test(id.trim());
}

function makeShortId() {
  return Utilities.getUuid().replace(/-/g, '').slice(0, 8);
}

function formatTimeSigSummary(state) {
  if (!state || !Array.isArray(state.measures) || state.measures.length === 0) {
    return '4/4';
  }
  return state.measures
    .slice(0, 6)
    .map(function (m) {
      const num = Number(m.numerator) || 4;
      const den = Number(m.denominator) || 4;
      const grp = Array.isArray(m.grouping) && m.grouping.length < num
        ? '(' + m.grouping.join('+') + ')'
        : '';
      const rep = Number(m.repeat) > 1 ? '×' + m.repeat : '';
      return num + '/' + den + grp + rep;
    })
    .join(' → ') + (state.measures.length > 6 ? ' …' : '');
}

function rowToPreset(row) {
  let state = {};
  try {
    state = JSON.parse(String(row[7] || '{}'));
  } catch (err) {
    state = {};
  }
  let tags = [];
  const rawTags = stripFormulaPrefix(row[4]);
  if (rawTags) {
    tags = rawTags
      .split(',')
      .map(function (t) { return t.trim(); })
      .filter(Boolean)
      .slice(0, 10);
  }
  const deletedRaw = String(row[10] || '').trim();
  return {
    id: String(row[0] || '').trim(),
    deviceId: String(row[1] || '').trim(),
    name: stripFormulaPrefix(row[2]),
    note: stripFormulaPrefix(row[3]),
    tags: tags,
    state: state,
    createdAt: String(row[8] || ''),
    updatedAt: String(row[9] || ''),
    deletedAt: deletedRaw ? deletedRaw : null,
  };
}

function readAllRows(sheet) {
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];
  return sheet.getRange(2, 1, lastRow - 1, HEADERS.length).getValues();
}

function sanitizeTagsArray(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = {};
  const out = [];
  for (let i = 0; i < raw.length; i++) {
    const t = String(raw[i] || '').trim().slice(0, 24);
    if (!t || seen[t]) continue;
    seen[t] = true;
    out.push(t);
    if (out.length >= 10) break;
  }
  return out;
}

function doGet(e) {
  try {
    const params = (e && e.parameter) || {};
    const action = String(params.action || 'list').trim();
    const sheet = getOrCreateSheet();

    if (action === 'ping') {
      const count = Math.max(0, sheet.getLastRow() - 1);
      return jsonResponse({
        ok: true,
        sheetName: SHEET_NAME,
        count: count,
        supportsAllScope: true,
        serverTime: new Date().toISOString(),
      });
    }

    const rows = readAllRows(sheet);

    if (action === 'get') {
      const id = String(params.id || '').trim();
      if (!isValidId(id)) {
        return jsonResponse({ ok: false, error: '無効なプリセットIDです。' });
      }
      for (let i = 0; i < rows.length; i++) {
        const preset = rowToPreset(rows[i]);
        if (preset.id === id && preset.deletedAt === null) {
          return jsonResponse({ ok: true, preset: preset });
        }
      }
      return jsonResponse({ ok: false, error: '指定されたIDのプリセットが見つかりません。' });
    }

    // Default: list presets (scope=all returns all devices' active presets for zero-setup cross-device sync)
    const scope = String(params.scope || '').trim();
    const deviceId = String(params.deviceId || '').trim();
    const listAll = scope === 'all' || !deviceId;

    if (!listAll && !isValidId(deviceId)) {
      return jsonResponse({ ok: false, error: '有効な deviceId が必要です。' });
    }

    const updatedSinceRaw = String(params.updated_since || '').trim();
    const sinceMs = updatedSinceRaw ? Date.parse(updatedSinceRaw) : 0;
    const hasSince = !isNaN(sinceMs) && sinceMs > 0;

    const matched = [];
    for (let i = 0; i < rows.length; i++) {
      const preset = rowToPreset(rows[i]);
      if (!listAll && preset.deviceId !== deviceId) continue;
      if (hasSince) {
        const updatedMs = Date.parse(preset.updatedAt);
        if (isNaN(updatedMs) || updatedMs <= sinceMs) continue;
      } else if (preset.deletedAt !== null) {
        continue;
      }
      matched.push(preset);
    }

    matched.sort(function (a, b) {
      return (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0);
    });

    return jsonResponse({
      ok: true,
      listAll: listAll,
      presets: matched,
      serverTime: new Date().toISOString(),
    });
  } catch (err) {
    return jsonResponse({
      ok: false,
      error: err && err.message ? err.message : 'スプレッドシート読み取りに失敗しました。',
    });
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
  } catch (err) {
    return jsonResponse({ ok: false, error: '混雑しています。少し待ってから再試行してください。' });
  }

  try {
    const rawBody = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    const body = JSON.parse(rawBody);
    const action = String(body.action || 'create').trim();
    const deviceId = String(body.deviceId || '').trim();

    if (!isValidId(deviceId)) {
      return jsonResponse({ ok: false, error: '有効な deviceId が必要です。' });
    }

    const sheet = getOrCreateSheet();
    const rows = readAllRows(sheet);
    const now = new Date().toISOString();

    if (action === 'create') {
      const name = String(body.name || '').trim().slice(0, 80);
      if (!name) {
        return jsonResponse({ ok: false, error: 'プリセット名を入力してください。' });
      }

      let activeCount = 0;
      const existingIds = {};
      for (let i = 0; i < rows.length; i++) {
        const rid = String(rows[i][0] || '').trim();
        existingIds[rid] = true;
        if (String(rows[i][1] || '').trim() === deviceId && !String(rows[i][10] || '').trim()) {
          activeCount++;
        }
      }
      if (activeCount >= MAX_PRESETS_PER_DEVICE) {
        return jsonResponse({ ok: false, error: '保存上限（200件）に達しています。' });
      }

      let id = isValidId(body.id) ? String(body.id).trim() : makeShortId();
      if (existingIds[id]) {
        id = Utilities.getUuid().slice(0, 12);
      }

      const tags = sanitizeTagsArray(body.tags);
      const state = body.state && typeof body.state === 'object' ? body.state : {};
      const stateJson = JSON.stringify(state);
      if (stateJson.length > 48000) {
        return jsonResponse({ ok: false, error: 'データサイズが大きすぎます。小節数を減らしてください。' });
      }
      const bpm = Number(state.bpm) || 120;
      const timeSig = formatTimeSigSummary(state);

      const newRow = [
        id,
        deviceId,
        safeCellText(name, 80),
        safeCellText(body.note || '', 500),
        safeCellText(tags.join(', '), 240),
        bpm,
        safeCellText(timeSig, 120),
        stateJson,
        now,
        now,
        '',
      ];
      sheet.appendRow(newRow);

      return jsonResponse({
        ok: true,
        preset: {
          id: id,
          deviceId: deviceId,
          name: name,
          note: String(body.note || '').trim().slice(0, 500),
          tags: tags,
          state: state,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
        },
      });
    }

    if (action === 'update') {
      const id = String(body.id || '').trim();
      if (!isValidId(id)) {
        return jsonResponse({ ok: false, error: '無効なプリセットIDです。' });
      }

      let targetRowIdx = -1;
      for (let i = 0; i < rows.length; i++) {
        if (String(rows[i][0] || '').trim() === id && !String(rows[i][10] || '').trim()) {
          targetRowIdx = i;
          break;
        }
      }
      if (targetRowIdx === -1) {
        return jsonResponse({ ok: false, error: '更新対象のプリセットが見つかりません。' });
      }

      const existing = rowToPreset(rows[targetRowIdx]);
      if (existing.deviceId !== deviceId) {
        return jsonResponse({ ok: false, error: '他の端末で作成されたプリセットは上書きできません。' });
      }

      const nextName = body.name !== undefined ? String(body.name || '').trim().slice(0, 80) : existing.name;
      if (!nextName) {
        return jsonResponse({ ok: false, error: 'プリセット名を入力してください。' });
      }
      const nextNote = body.note !== undefined ? String(body.note || '').trim().slice(0, 500) : existing.note;
      const nextTags = body.tags !== undefined ? sanitizeTagsArray(body.tags) : existing.tags;
      const nextState = body.state !== undefined && typeof body.state === 'object' ? body.state : existing.state;
      const stateJson = JSON.stringify(nextState);
      if (stateJson.length > 48000) {
        return jsonResponse({ ok: false, error: 'データサイズが大きすぎます。小節数を減らしてください。' });
      }

      const updatedRow = [
        existing.id,
        existing.deviceId,
        safeCellText(nextName, 80),
        safeCellText(nextNote, 500),
        safeCellText(nextTags.join(', '), 240),
        Number(nextState.bpm) || 120,
        safeCellText(formatTimeSigSummary(nextState), 120),
        stateJson,
        existing.createdAt,
        now,
        '',
      ];
      sheet.getRange(targetRowIdx + 2, 1, 1, HEADERS.length).setValues([updatedRow]);

      return jsonResponse({
        ok: true,
        preset: {
          id: existing.id,
          deviceId: existing.deviceId,
          name: nextName,
          note: nextNote,
          tags: nextTags,
          state: nextState,
          createdAt: existing.createdAt,
          updatedAt: now,
          deletedAt: null,
        },
      });
    }

    if (action === 'delete') {
      const id = String(body.id || '').trim();
      if (!isValidId(id)) {
        return jsonResponse({ ok: false, error: '無効なプリセットIDです。' });
      }

      let targetRowIdx = -1;
      for (let i = 0; i < rows.length; i++) {
        if (String(rows[i][0] || '').trim() === id) {
          targetRowIdx = i;
          break;
        }
      }
      if (targetRowIdx === -1) {
        return jsonResponse({ ok: false, error: '削除対象のプリセットが見つかりません。' });
      }

      const existing = rowToPreset(rows[targetRowIdx]);
      if (existing.deviceId !== deviceId) {
        return jsonResponse({ ok: false, error: '他の端末で作成されたプリセットは削除できません。' });
      }

      sheet.getRange(targetRowIdx + 2, 10, 1, 2).setValues([[now, now]]);
      return jsonResponse({ ok: true, id: id, deletedAt: now });
    }

    return jsonResponse({ ok: false, error: '未対応のアクションです。' });
  } catch (err) {
    return jsonResponse({
      ok: false,
      error: err && err.message ? err.message : 'スプレッドシート保存に失敗しました。',
    });
  } finally {
    lock.releaseLock();
  }
}
