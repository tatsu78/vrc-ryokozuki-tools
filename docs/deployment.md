# デプロイと運用

[README](../README.md) · [開発ガイド](development.md) · [設計と仕様](design.md)

## リポジトリ

`main` は同じ履歴で、次の2か所に置いています。

| リポジトリ | 公開 | 役割 |
| --- | --- | --- |
| `tatsu78/vrc-ryokozuki-tools` | 公開 | 参照用（[LICENSE](../LICENSE)） |
| `tatsu78/vrc-ryokozuki-syukai-web` | 非公開 | Cloudflare Pages の接続先 |

非公開側のブランチとプルリクエストには、公開前の古い履歴が残っています。公開側は、作成者メールとテスト用の人名などを書き換えた履歴から作りました。そのため、非公開側の `main` 以外の参照は公開側へ送らないでください。`git push --all` や `--mirror` も使いません。

手元では、`origin` の push 先を両方にして、`git push` 一回で両方を更新します。

```sh
git clone https://github.com/tatsu78/vrc-ryokozuki-tools.git
git remote set-url --add --push origin https://github.com/tatsu78/vrc-ryokozuki-tools.git
git remote set-url --add --push origin https://github.com/tatsu78/vrc-ryokozuki-syukai-web.git
```

コミットの作成者メールには GitHub の noreply アドレスを使います。Discord 通知のコミットへのリンクは、ビルド時の `origin` である非公開側を指します。

## Cloudflare Pages

`main` への push で自動再デプロイされます。

| 項目 | 設定 |
| --- | --- |
| Framework preset | None |
| Build command | `node notify-discord.mjs` |
| Build output directory | `public` |

アプリのビルド工程はなく、`public/` の中身をそのまま配信します。Build command は Discord 通知を送るためのものです。Node.js のバージョンは [`.nvmrc`](../.nvmrc)（22）で指定しています。

配信するファイルは `public/` に置いてください。リポジトリ直下を出力先にすると、README・運用スクリプト・検討用ページまで公開されます。`docs/`・`dev/`・`tests/` は配信対象に含めません。

## 動画作成ツールの認証

本番の `/video.html` は Cloudflare Access（Zero Trust）のメール認証で保護しています。ページが配信される前に認証する構成で、ページ内の合言葉は廃止しています。

利用者を追加・削除するときは、Cloudflare の **Zero Trust → Access → Applications** で `/video.html` のポリシーを変更します。リポジトリの変更やデプロイは不要です。

写真側のフッターから動画側へ進むときの確認画面は、認証画面へ突然移動しないための案内です。認証の仕組みは Cloudflare 側にあります。

### 以前の合言葉の実装を調べる

削除した実装は Git の履歴から参照できます。

```sh
git log --oneline -S PASS_HASH -- public/video.html
```

削除コミットを `git show <ハッシュ>` で確認すると、当時の `.gate`、フォーム、`digest()` / `remember()` / `unlock()` などの差分を読めます。

ブラウザ内で照合する合言葉はアクセス制御にはなりません。当時の実装もコンソールから解除できるものでした。履歴を再利用するときはこの制約を踏まえ、他で使っている合言葉を使い回さないでください。

## Discord 通知

[notify-discord.mjs](../notify-discord.mjs) がデプロイ先URLとコミットへのリンクを送ります。`main` は緑の Production、他のブランチは青の Preview として表示します。

通知は上記の Build command の実行中に送ります。公開完了後の確認通知ではなく、そのURLが配信可能になったことまでは検証しません。

Cloudflare Pages の **Settings → Variables and Secrets** に設定します。

| 環境変数 | 要否 | 内容 |
| --- | --- | --- |
| `DISCORD_WEBHOOK_URL` | 通知する場合に必須・Secret | Webhook URL。Production と Preview の両方に設定 |
| `PRODUCTION_URL` | 任意 | 独自ドメインなどの本番URL。未設定なら `CF_PAGES_URL` |
| `PRODUCTION_BRANCH` | 任意 | 本番ブランチ名。既定は `main` |

`CF_PAGES_URL` / `CF_PAGES_BRANCH` / `CF_PAGES_COMMIT_SHA` は Cloudflare Pages がビルド時に渡します。通知スクリプトは `fetch` を使うため Node.js 18 以上が必要です。

Webhook URL が未設定の場合や送信に失敗した場合は通知をスキップし、デプロイを継続します。片方の環境だけ通知されないときは、その環境の Secret 設定を確認してください。
