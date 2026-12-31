/**
 * すべての端末でログイン不要・事前作業不要で GAS 連携するための共通設定ファイル。
 *
 * 【管理者が1回だけ設定する方法（どちらか一方）】
 * A) 下の DEFAULT_GAS_WEBAPP_URL にデプロイ済み GAS のウェブアプリ URL
 *    （https://script.google.com/macros/s/.../exec）を貼り付けて GitHub へプッシュする。
 * B) GitHub リポジトリの Settings → Secrets and variables → Actions → Variables に
 *    `VITE_GAS_WEBAPP_URL` として同じ URL を登録してデプロイする（環境変数が優先されます）。
 *
 * これで以降、PC・スマホ・タブレットなどすべての端末で開いた瞬間から自動的に
 * 同じ Google スプレッドシートと同期されます。
 */
export const DEFAULT_GAS_WEBAPP_URL =
  'https://script.google.com/macros/s/AKfycbxipkqsZz7WcZslDh7_UVLlszlvZAii0vmHLRZNH9kHJ2Ozgfdav_y3o0Gvr2J4TErA/exec';
