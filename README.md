# 📑 Bookmark Batch Opener

Raindrop.io のブックマークを一括オープン＆アクティブタブを X にシェアする Chrome 拡張機能。

## 機能

### 📑 一括オープン
- Raindrop.io のブックマークを期間指定で一括オープン（**1日 / 3日 / 1週間**）
- コレクション単位でのフィルタリング

### 𝕏 シェア
- 閲覧中のページを X（Twitter）にワンクリックでシェア
- コメント入力欄でテキストを追加可能
- **✨ AIコメント生成**: ボタンを押すと UI/UX デザインのプロ視点でのコメントを自動生成（Anthropic API 使用）

## インストール

1. このフォルダをダウンロード
2. Chrome で `chrome://extensions/` を開く
3. 「デベロッパーモード」を ON
4. 「パッケージ化されていない拡張機能を読み込む」→ `bookmark-opener` フォルダを選択

## 設定

### Raindrop.io（一括オープン機能に必要）
1. [Raindrop.io → 設定 → 連携](https://app.raindrop.io/settings/integrations) を開く
2. 「開発者向け」→「アプリを作成」→「テストトークンを作成」
3. トークンを設定画面にペースト

### Anthropic API（AIコメント生成に必要、オプション）
1. [Anthropic Console → API Keys](https://console.anthropic.com/settings/keys) を開く
2. 「Create Key」でキーを作成
3. キーを設定画面にペースト

> X シェア機能自体は API キーなしで利用できます。AI コメント生成のみ Anthropic API キーが必要です。
