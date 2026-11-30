# デプロイと運用

[README](../README.md) · [開発ガイド](development.md) · [設計と仕様](design.md)

## リポジトリ

開発と配信は公開リポジトリ `tatsu78/vrc-ryokozuki-tools` で行います。参照のための公開で、利用条件は [LICENSE](../LICENSE) のとおりです。コミットの作成者メールには GitHub の noreply アドレスを使います。

以前の非公開リポジトリ `tatsu78/vrc-ryokozuki-syukai-web` は、旧URLの転送のためだけに残しています。

| 旧URL | 配信元 | 内容 |
| --- | --- | --- |
| `vrc-ryokozuki-syukai-web.pages.dev` | 非公開リポジトリの `moved` ブランチ | 全パスを `vrc-ryokozuki-tools.pages.dev` の同じパスへ 301 転送 |

非公開リポジトリには、公開前の古い履歴（作成者メールとテスト用の人名などを書き換える前のもの）が残っています。そこのブランチやコミットを公開リポジトリへ送らないでください。旧Pagesプロジェクトを消すときは、旧URLが他人に取得されて古いリンクの行き先が変わる可能性を踏まえて判断します。

## Cloudflare Pages

プロジェクト名は `vrc-ryokozuki-tools`（`vrc-ryokozuki-tools.pages.dev`）です。公開リポジトリの `main` への push で自動再デプロイされます。

| 項目 | 設定 |
| --- | --- |
| Framework preset | None |
| Build command | `node notify-discord.mjs` |
| Build output directory | `public` |

アプリのビルド工程はなく、`public/` の中身をそのまま配信します。Build command は Discord 通知を送るためのものです。Node.js のバージョンは [`.nvmrc`](../.nvmrc)（22）で指定しています。

配信するファイルは `public/` に置いてください。リポジトリ直下を出力先にすると、README・運用スクリプト・検討用ページまで公開されます。`docs/`・`dev/`・`tests/` は配信対象に含めません。

## 動画作成ツールの認証

現在、`vrc-ryokozuki-tools.pages.dev` の `/video` は認証なしで開けます。旧URLでは `/video.html` を Cloudflare Access（Zero Trust）のメール認証で保護していましたが、新しいホストには設定していません。ページ内の合言葉は廃止済みです。

写真側のフッターから動画側へ進むときの確認画面は、認証画面へ突然移動しないための案内です。認証を戻すときにそのまま使えるよう、文言は「メール認証が必要です」のまま残しています。

認証を戻すときは次のとおりです。リポジトリの変更やデプロイは不要です。

- **Zero Trust → Access → Applications** で、旧URL用のアプリケーションに `vrc-ryokozuki-tools.pages.dev` の宛先を追加します。Pages は `/video.html` を `/video` へ転送するため、両方のパスを入れます。利用者の追加・削除もこのアプリケーションのポリシーで行います。
- デプロイごとのプレビューURL（`*.vrc-ryokozuki-tools.pages.dev`）は、Pages の **Settings → General → Access policy** で保護します。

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
