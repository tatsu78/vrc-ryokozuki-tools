# 作業ガイド

旅行好き集会（VRChat）向けの静的ブラウザツールです。

## 必要な資料

作業に関係する節を読んでください。

- 起動・ファイル構成・検証：[docs/development.md](docs/development.md)
- 画像配置・共有・動画・並び順コードの仕様と制約：[docs/design.md](docs/design.md)
- Cloudflare Pages・Access・Discord通知：[docs/deployment.md](docs/deployment.md)

## 変更時の注意

- 配信対象は `public/`。`dev/` は検討用ページで、本体とは別です。
- `file://` での起動と通常の script 読み込みを保ってください。
- 写真側のプレビューと出力は共通の `metrics()` に合わせます。文字入力だけの更新は `renderText()` を使います。
- 写真の配置を変えたら、動画側の切り出し範囲・`LAYOUT_CELLS`・自己テストの描画も照合してください。
- 並び順コードは保存済み画像との互換性を維持します。形式は `public/js/image-code.js` に集約されています。

## 検証と記録

- 共通コードを変更したら `node --test tests/image-code.test.cjs` を実行してください。
- 画面・描画・共有・動画を変更したら、関係するページの `?selftest=1` と該当操作を確認してください。自己テストの詳細は開発ガイドを参照してください。
- 仕様変更は対応する `docs/` の節を更新します。README は概要・使い方・資料への入口に保ち、実装の詳細や作業記録を追記しないでください。
- 説明は一か所に置き、他からリンクします。作業経過はコミットやPRに残してください。
