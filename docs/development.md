# 開発ガイド

[README](../README.md) · [設計と仕様](design.md) · [デプロイと運用](deployment.md)

## ローカルで動かす

[public/index.html](../public/index.html) をブラウザで直接開けば動きます。アプリのビルド工程も依存パッケージのインストールもありません。動画側は [public/video.html](../public/video.html) です。

配信・コピーするときは `public/` 全体を対象にしてください。JavaScript は `file://` での起動と、コンソールからの `metrics()` などの確認を保つため、通常のスクリプトとして読み込みます。

共有機能の確認には HTTPS または `localhost` が必要です。スマホから LAN の HTTP サーバーを開いても共有は使えません。実機での確認には Cloudflare Pages のプレビューなどを使ってください。

Node.js を使う検証と通知スクリプトのバージョンは [`.nvmrc`](../.nvmrc)（22）に合わせます。

## ファイル構成

| ファイル | 役割 |
| --- | --- |
| [public/index.html](../public/index.html) | 写真画像作成ツールの画面・メタ情報 |
| [public/css/index.css](../public/css/index.css) | 写真側のスタイル |
| [public/js/index.js](../public/js/index.js) | 写真側の画面操作・画像生成・共有 |
| [public/js/index.selftest.js](../public/js/index.selftest.js) | 写真側のブラウザ自己テスト |
| [public/video.html](../public/video.html) | 動画作成・画像リネームの画面・メタ情報 |
| [public/css/video.css](../public/css/video.css) | 動画側のスタイル |
| [public/js/video.js](../public/js/video.js) | 画像の読み込み・並べ替え・動画生成・共有 |
| [public/js/video.selftest.js](../public/js/video.selftest.js) | 動画側のブラウザ自己テスト |
| [public/js/zip.js](../public/js/zip.js) | リネームした画像のZIP生成 |
| [public/js/image-code.js](../public/js/image-code.js) | 両ページ共通の並び順コードの形式・符号化・復号 |
| [tests/image-code.test.cjs](../tests/image-code.test.cjs) | 共通コードの互換性テスト |
| [notify-discord.mjs](../notify-discord.mjs) | Cloudflare Pages のデプロイ通知 |
| `dev/` | 押印や操作画面の検討用ページ |

`image-code.js` は各ページの本体より先に読み込みます。描画色と画像内の読み取り位置は各ページで管理しています。

## 検証

### 共通コードの互換性

```sh
node --test tests/image-code.test.cjs
```

共通化前の出力を固定した [tests/image-code-v1.json](../tests/image-code-v1.json) と照合し、1ビット破損・未知の版・CRCの既知値も検証します。

### ブラウザの自己テスト

各ページを `?selftest=1` 付きで開き、開発者ツールのコンソールを確認します。

- `public/index.html?selftest=1`
- `public/video.html?selftest=1`

写真側では、写真の向き・文字量・投稿者名の長さ・レイアウト・写真の入れ方を組み合わせて、次を検証します。

- マス目の比・重なり、レイアウト間の写真・ミシン目・本文の位置の一致
- 本文の枠への収まり、半角・全角の上限、入力欄と画像の折り返しの一致
- トリミング枠、写真ごとの入れ方、削除時の状態の繰り上がり、空き枠の番号
- 押印の可動域と日付の可読性、写真不足・名前なし・IDの誤りの検出
- 共有するファイル・文・ファイル名、端末ごとのボタン表示、iOS の長押し保存
- 結果画面のボタンの高さと上端、「メモも共有する」の表示条件
- 文字入力時に写真や押印を作り直さないこと、動画への移動前の確認
- 並び順コードの位置・寸法・押印との距離・符号化と復号・破損検出

動画側では、5種の見せ方ごとのコマ順、切り出し範囲、16:9 への配置、コードの読み取りとマス目探しを検証します。コードなし・破損・縮小画像に加え、紙色の写真や隙間に似た縞なども対象です。縮小・JPEG再圧縮の検証は非同期なので、最後の結果まで確認してください。

写真側との配置の照合方法と検出テストの範囲は、設計書の[配置を変更したとき](design.md#配置を変更したとき)を参照してください。

共有シートや保存先、実際のアプリへの添付順は、対象端末でも確認します。

## 見た目や配置を変える

寸法と描画の関係は [設計と仕様](design.md) を参照してください。写真側の配置を変えた場合は、動画側の切り出し範囲・`LAYOUT_CELLS`・検証用画像も照合します。

### 調整パネル

写真側に `?lab` または `#lab` を付けると、台紙のふち・写真とメモの余白・押印・角丸・切り欠きを調整できます。スライダーは `FRAME` を書き換えるため、プレビューと出力画像の両方が変わります。値は保存されず、再読み込みで戻ります。

決めた値はパネルに出る `FRAME = {...}` を本体に反映し、動画側の `PHOTO_BOTTOM` / `PHOTO_LEFT` / `PHOTO_RIGHT` なども合わせます。警告が出る組み合わせは、写真やメモと切り欠きの重なりも確認してください。

HTTPS 上ではクエリ・ハッシュを明示したときだけ開きます。それ以外（`file://`・localhost・エディタのプレビューなど）では `Shift+L` と開閉状態の記憶も使えます。判定は `location.protocol !== 'https:'` です。文字入力中はショートカットを無効にしています。

### 検討用ページ

| ページ | 用途 |
| --- | --- |
| [dev/stamp-lab.html](../dev/stamp-lab.html) | 押印の骨格・字間・文言・弧の位置・`STAMP_BALANCE` の比較 |
| [dev/stamp-100th.html](../dev/stamp-100th.html) | 第100回の記念押印の比較（採用案は「0a 同じ大きさ」） |
| [dev/m3-lab.html](../dev/m3-lab.html) | 現状／BeerCSS／手書きの Material 3 の操作画面の比較 |

検討用ページを変更しても本体の出力は変わりません。`m3-lab.html` の「現状」だけは本体を読み込みます。BeerCSS の全体スタイルが他の案を巻き込まないよう、比較案は iframe で分離しています。

## ドキュメントの更新先

- 使い始めるための説明や公開URL：`README.md`
- 起動・構成・検証・調整方法：このファイル
- 現在の仕様・制約・設計の理由：[design.md](design.md)
- ホスティング・認証・通知：[deployment.md](deployment.md)
- AIが作業するときの短い指示：[AGENTS.md](../AGENTS.md)

詳細は一か所に置き、他からリンクします。README には利用者に必要な情報を反映し、作業経過や試行錯誤はコミット・PRに残してください。

### コードコメント

コードの近くには、単位やデータの契約、計算上の制約、ブラウザ固有の回避策、テストの意図など、変更時に必要な説明を残します。操作方法・機能全体の仕様・検証記録の詳説は対応する資料に置き、コメントから参照してください。同じ説明を複製したり、現在の定義値を文章に書き写したりするのは避けます。
