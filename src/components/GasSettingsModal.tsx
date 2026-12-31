import { useEffect, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Copy, FileSpreadsheet, Link2, Unlink, X } from 'lucide-react';
import { GAS_SCRIPT_SOURCE } from '../constants/gasScript';
import {
  buildGasShareUrl,
  getGasUrl,
  getGasUrlSource,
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
  const [copiedShareUrl, setCopiedShareUrl] = useState(false);
  const [showCodePreview, setShowCodePreview] = useState(false);

  const currentUrl = getGasUrl();
  const urlSource = getGasUrlSource();
  const isGlobalSource = urlSource === 'env' || urlSource === 'config';
  const shareableGasUrl = isValidGasUrl(urlInput) ? urlInput : isValidGasUrl(currentUrl) ? currentUrl : '';

  useEffect(() => {
    if (open) {
      setUrlInput(getGasUrl());
      setTestMessage(null);
      setCopiedCode(false);
      setCopiedShareUrl(false);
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

  const handleCopyShareUrl = async () => {
    if (!shareableGasUrl) return;
    try {
      await navigator.clipboard.writeText(buildGasShareUrl(shareableGasUrl));
      setCopiedShareUrl(true);
      window.setTimeout(() => setCopiedShareUrl(false), 2200);
    } catch {
      setTestMessage({ ok: false, text: '連携URLのコピーに失敗しました。' });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-[#131720] border border-[#2A3346] rounded-xl p-4 sm:p-6 space-y-5 sm:space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="w-5 h-5 text-emerald-400 shrink-0" />
            <div>
              <h3 className="text-base font-semibold text-white">
                Googleスプレッドシート（GAS）連携設定
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                共通URLを1度設定すれば、全端末でログイン不要・事前作業不要で自動連携します。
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

        {/* Active connection source banner */}
        {isGlobalSource && (
          <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200 leading-relaxed">
            <span className="font-semibold text-emerald-300">
              共通設定で連携中（全端末で事前作業不要）
            </span>
            <span className="text-emerald-200/80">
              {' '}— {urlSource === 'env' ? '環境変数 VITE_GAS_WEBAPP_URL' : 'src/config/cloudConfig.ts'} が適用されています。PC・スマホ・タブレットのいずれで開いても、ログインやURL入力なしで同じスプレッドシートに同期されます。
            </span>
          </div>
        )}
        {urlSource === 'local' && (
          <div className="rounded-lg border border-sky-500/40 bg-sky-500/10 px-4 py-3 text-xs text-sky-200 leading-relaxed">
            <span className="font-semibold text-sky-300">この端末のみの設定</span>
            <span className="text-sky-200/80">
              {' '}— 下の「他端末へそのまま連携するURLをコピー」から開くか、管理者が <span className="font-mono">src/config/cloudConfig.ts</span>（または <span className="font-mono">VITE_GAS_WEBAPP_URL</span>）へ登録すると全端末で事前作業が不要になります。
            </span>
          </div>
        )}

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
              className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-[#0E1118] border border-[#2A3346] font-mono text-base sm:text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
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

          {shareableGasUrl && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => void handleCopyShareUrl()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-[#0E1118] border border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/10 transition-colors whitespace-nowrap shrink-0"
              >
                {copiedShareUrl ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
                {copiedShareUrl ? '連携URLをコピーしました' : '他端末へそのまま連携するURLをコピー'}
              </button>
              <span className="text-[11px] text-slate-400">
                開くだけでこのURLが自動設定されます（<span className="font-mono">?gas=...</span>）
              </span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div>
              {urlSource === 'local' && (
                <button
                  type="button"
                  onClick={() => {
                    onDisconnect();
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg text-rose-300 hover:bg-rose-500/10 transition-colors whitespace-nowrap"
                >
                  <Unlink className="w-3.5 h-3.5" />
                  この端末の設定を解除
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

        {/* One-time admin setup guide */}
        <div className="pt-5 border-t border-[#232A38] space-y-3">
          <h4 className="text-sm font-semibold text-white">
            管理者による初回1回のみのセットアップ（全端末で作業不要にする手順）
          </h4>
          <ol className="space-y-2 text-xs text-slate-300 leading-relaxed list-decimal list-inside">
            <li>
              Google スプレッドシートを新規作成し、メニュー「<span className="text-white">拡張機能</span>」→「<span className="text-white">Apps Script</span>」を開きます。
            </li>
            <li>
              エディタ内のコードをすべて削除し、下のボタンでコピーしたコードを貼り付けて保存（<span className="font-mono">Ctrl+S</span> / <span className="font-mono">Cmd+S</span>）します。
            </li>
            <li>
              右上「<span className="text-white">デプロイ</span>」→「<span className="text-white">新しいデプロイ</span>」→ 種類「<span className="text-white">ウェブアプリ</span>」・実行するユーザー「<span className="text-white">自分</span>」・アクセスできるユーザー「<span className="text-white">全員</span>」でデプロイします。
            </li>
            <li>
              発行された URL（末尾 <span className="font-mono">/exec</span>）を <span className="font-mono text-amber-300">src/config/cloudConfig.ts</span> の <span className="font-mono text-amber-300">DEFAULT_GAS_WEBAPP_URL</span>（または GitHub Actions 変数 <span className="font-mono text-amber-300">VITE_GAS_WEBAPP_URL</span>）に1度だけ設定して公開すると、以後すべての端末でログイン不要・事前作業不要になります。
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
