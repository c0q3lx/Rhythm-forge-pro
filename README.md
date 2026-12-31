# RhythmForge Pro

高精度サブディビジョン、5チャンネル音価別ミキサー、変拍子シーケンス、予備拍（COUNT-IN）を備えたWebメトロノームです。

## Googleスプレッドシート + GAS で変拍子を保存する手順

### すべての端末でログイン不要・事前作業不要にする手順（管理者1回のみ）

1. Google スプレッドシートを新規作成します。
2. メニュー「**拡張機能 → Apps Script**」を開きます。
3. エディタ内の既存コードを削除し、[`gas/Code.gs`](./gas/Code.gs) の内容を貼り付けて保存します（アプリ内の **プリセット → GAS連携設定** からもワンクリックでコピーできます）。
4. 右上の「**デプロイ → 新しいデプロイ**」をクリックし、種類で「**ウェブアプリ**」を選択します。
   - 実行するユーザー: **自分**
   - アクセスできるユーザー: **全員**
5. 発行されたウェブアプリURL（`https://script.google.com/macros/s/.../exec`）を、次の **どちらか** に1回だけ設定してビルド・公開します。
   - **リポジトリで固定する**: [`src/config/cloudConfig.ts`](./src/config/cloudConfig.ts) の `DEFAULT_GAS_WEBAPP_URL` に貼り付ける
   - **GitHub Actions で渡す**: リポジトリの **Settings → Secrets and variables → Actions → Variables** に `VITE_GAS_WEBAPP_URL` を登録する

設定後は、PC・スマホ・タブレットのいずれから開いても**ログイン不要・URL入力不要**で同じスプレッドシートに自動連携されます。既定では全端末で保存されたプリセットを一覧共有でき（**すべて（全端末） / この端末のみ** で切替可能）、上書き・削除は保存元の端末のみに制限されます。

### ビルドを変更せず別端末へすぐ連携したい場合

アプリの **プリセット → GAS連携設定** から「**他端末へそのまま連携するURLをコピー**」を押すと、`?gas=...` 付きURLが作成されます。他端末でそのリンクを開くだけで自動連携されます。

スプレッドシートには `Presets` シートが自動作成され、`bpm`・拍子構成（例: `4/4 → 7/8(2+2+3)×2`）・`stateJson`・更新日時などが保存されます。

## GitHub Pages で公開する手順

- **方法A（推奨）**: リポジトリの **Settings → Pages → Source: GitHub Actions** を選択します（`main` / `master` へのプッシュで自動公開）。
- **方法B**: **Settings → Pages → Source: Deploy from a branch** で **`main` / `/docs`** を選択します（コード変更後は `npm run build:pages` を実行）。

## ローカル開発

```bash
npm install
npm run dev          # Express API + Vite 開発サーバー（ポート 3000）
npm run build        # ./dist に静的ビルド
npm run build:pages  # ./docs に GitHub Pages 用静的ビルド
npm run lint         # TypeScript 型チェック
```
