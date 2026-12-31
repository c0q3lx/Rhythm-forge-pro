import { useEffect, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Copy, FileSpreadsheet, Unlink, X } from 'lucide-react';
import { GAS_SCRIPT_SOURCE } from '../constants/gasScript';
import {
  getGasUrl,
  isValidGasUrl,
  normalizeGasUrl,
  testGasConnection,
} from '../services/storageService';

interface GasSettingsModalProps {
  open: boolean;
  onClose: () => void;
  onSaveUrl: (url: string) => void;
  onDisconnect: () => void;
}

export function GasSettingsModal({
  open,
  onClose,
  onSaveUrl,
  onDisconnect,
}: GasSettingsModalProps) {
  const [urlInput, setUrlInput] = useState('');
  const [isTesting, setIsTesting] = useState(false);
  const [testMessage, setTestMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [showCodePreview, setShowCodePreview] = useState(false);

  const currentUrl = getGasUrl();

  useEffect(() => {
    if (open) {
      setUrlInput(getGasUrl());
      setTestMessage(null);
      setCopiedCode(false);
    }
  }, [open]);

  if (!open) return null;

  const handleTest = async () => {
    const cleaned = urlInput.trim();
    if (!cleaned) {
      setTestMessage({ ok: false, text: 'ウェブアプリURLを入力してください。' });
      return;
    }
    if (!isValidGasUrl(cleaned)) {
      setTestMessage({
        ok: false,
        text: 'URLは https://script.google.com/macros/s/.../exec の形式で入力してください。',
      });
      return;
    }
    setIsTesting(true);
    setTestMessage(null);
    try {
      const result = await testGasConnection(cleaned);
      setTestMessage({
        ok: true,
        text: `接続成功（シート「${result.sheetName}」/ 現在 ${result.count} 行）`,
      });
    } catch (err) {
      setTestMessage({
        ok: false,
        text:
          err instanceof Error
            ? err.message
            : '接続に失敗しました。「アクセスできるユーザー: 全員」でデプロイされているか確認してください。',
      });
    } finally {
      setIsTesting(false);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = urlInput.trim();
    if (!cleaned) {
      setTestMessage({ ok: false, text: 'ウェブアプリURLを入力してください。' });
      return;
    }
    if (!isValidGasUrl(cleaned)) {
      setTestMessage({
        ok: false,
        text: 'URLは https://script.google.com/macros/s/.../exec の形式で入力してください。',
      });
      return;
    }
    onSaveUrl(normalizeGasUrl(cleaned));
    onClose();
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(GAS_SCRIPT_SOURCE);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      setTestMessage({ ok: false, text: 'コピーに失敗しました。コード欄から手動で選択してください。' });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-[#131720] border border-[#2A3346] rounded-xl p-6 space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="w-5 h-5 text-emerald-400 shrink-0" />
            <div>
              <h3 className="text-base font-semibold text-white">
                Googleスプレッドシート（GAS）連携設定
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                GitHub Pages 上でも自分のスプレッドシートに変拍子シーケンスを保存・共有できます。
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-[#1E2534]"
            aria-label="閉じる"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* URL form */}
        <form onSubmit={handleSave} className="space-y-3">
          <label htmlFor="gas-url-input" className="block text-xs font-medium text-slate-200">
            デプロイした GAS ウェブアプリ URL
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              id="gas-url-input"
              type="url"
              value={urlInput}
              onChange={(e) => {
                setUrlInput(e.target.value);
                setTestMessage(null);
              }}
              placeholder="https://script.google.com/macros/s/.../exec"
              className="flex-1 px-3 py-2 rounded-lg bg-[#0E1118] border border-[#2A3346] font-mono text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
            />
            <button
              type="button"
              onClick={() => void handleTest()}
              disabled={isTesting || !urlInput.trim()}
              className="px-4 py-2 text-xs font-medium rounded-lg bg-[#1E2534] text-slate-200 border border-[#323C4F] hover:border-emerald-400/60 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
            >
              {isTesting ? '確認中...' : '接続テスト'}
            </button>
          </div>

          {testMessage && (
            <p className={`text-xs ${testMessage.ok ? 'text-emerald-400' : 'text-rose-400'}`}>
              {testMessage.text}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div>
              {currentUrl && (
                <button
                  type="button"
                  onClick={() => {
                    onDisconnect();
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg text-rose-300 hover:bg-rose-500/10 transition-colors whitespace-nowrap"
                >
                  <Unlink className="w-3.5 h-3.5" />
                  連携を解除
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium rounded-lg text-slate-300 hover:bg-[#1E2534] transition-colors"
              >
                キャンセル
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-500 text-[#0B0D12] hover:bg-emerald-400 transition-colors whitespace-nowrap"
              >
                保存して連携
              </button>
            </div>
          </div>
        </form>

        {/* 3-step setup guide */}
        <div className="pt-5 border-t border-[#232A38] space-y-3">
          <h4 className="text-sm font-semibold text-white">セットアップ手順（初回のみ・約2分）</h4>
          <ol className="space-y-2 text-xs text-slate-300 leading-relaxed list-decimal list-inside">
            <li>
              Google スプレッドシートを新規作成し、メニュー「<span className="text-white">拡張機能</span>」→「<span className="text-white">Apps Script</span>」を開きます。
            </li>
            <li>
              エディタ内のコードをすべて削除し、下のボタンでコピーしたコードを貼り付けて保存（<span className="font-mono">Ctrl+S</span> / <span className="font-mono">Cmd+S</span>）します。
            </li>
            <li>
              右上「<span className="text-white">デプロイ</span>」→「<span className="text-white">新しいデプロイ</span>」→ 種類で「<span className="text-white">ウェブアプリ</span>」を選び、アクセスできるユーザーを「<span className="text-white">全員</span>」にしてデプロイします。発行された URL（末尾が <span className="font-mono">/exec</span>）を上の欄に貼り付ければ完了です。
            </li>
          </ol>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => void handleCopyCode()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-500 text-[#0B0D12] hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
            >
              {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedCode ? 'コピーしました' : 'GASコードをコピー'}
            </button>
            <button
              type="button"
              onClick={() => setShowCodePreview((v) => !v)}
              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium rounded-lg bg-[#0E1118] border border-[#2A3346] text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              {showCodePreview ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              {showCodePreview ? 'コードを隠す' : 'コードを表示'}
            </button>
          </div>

          {showCodePreview && (
            <pre className="mt-2 p-3 rounded-lg bg-[#0B0D12] border border-[#232A38] font-mono text-[11px] text-slate-300 overflow-x-auto max-h-60 whitespace-pre">
              {GAS_SCRIPT_SOURCE}
            </pre>
          )}
        </div>
      </div>
    </div>
  );
}
