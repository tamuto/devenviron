# denv-antigravity

Google の [Antigravity CLI](https://antigravity.google/product/antigravity-cli/)（`agy`）を動かすための環境。

**agy の Remote Control を1つ常駐させ、
[antigravity.google.com](https://antigravity.google.com) や Antigravity Mobile から使う。**
1つで全プロジェクトを扱え、フォルダはブラウザの「Add folder」で追加する。

[denv-claudecode](../denv-claudecode/README.md) はプロジェクトごとに booth でセッションを起こすが、
agy で同じことをすると、起こした数だけ別の名前で一覧に並び、同じプロジェクトが重複して見える。
プロジェクトと会話は `~/.gemini` に残るので、booth で閉じても一覧からは消えない。
そのため、こちらは booth を使わず常駐させる。

`WORKSPACES_ROOT` や `.env`、AWS 認証情報の分け方、コンテナ内からの docker 利用など、
共通する事項は denv-claudecode の README を参照。ここには異なる点だけを書く。
denv-claudecode とは compose プロジェクトもイメージも別なので、同時に動かしてよい。

## セットアップ

### 1. 設定の置き場所をホスト側に用意する

`setup.sh` を実行済みでも、`.gemini` が無ければ作っておく。

```bash
denv=$WORKSPACES_ROOT/.devcontainer/denv

mkdir -p $denv/.gemini $denv/.ssh $denv/.aws-agent $denv/.config/git
touch $denv/.aws-agent/config $denv/.aws-agent/credentials
touch $denv/.config/git/config $denv/.config/git/credentials $denv/.npmrc
```

### 2. ビルドしてログインする

```bash
docker compose build
docker compose run --rm denv agy
```

画面の指示に沿って、ログインと初期設定を済ませる。
ログインは表示された URL を手元のブラウザで開き、得られたコードを貼り付ける。
初期設定にはデータ提供への同意の項目があるが、チェックは任意で、外したまま進められる。

続けて `/model` でモデルを選んでおく。未選択だと、最初の依頼が
`plan model not specified` で失敗することがある。終わったら `/exit` で抜ける。

**ログインより先に起動しないこと。** 未ログインだと常駐がすぐ終了し、再起動を繰り返す。

### 3. 常駐させる

```bash
docker compose up -d
docker compose logs denv      # Authenticated as … と出ればよい
```

[antigravity.google.com](https://antigravity.google.com) の一覧に `denv-agy-…` が出る。
開いて「Add folder」で `/workspaces` の下のプロジェクトを追加する。

## 永続化しているもの

agy が書き込むものはすべて `~/.gemini` に入るため、
ホスト側の `.devcontainer/denv/.gemini` をここへマウントしている。

| パス（`~/.gemini` から） | 内容 |
| --- | --- |
| `antigravity-cli/settings.json` | CLI の設定、信頼済みフォルダ |
| `antigravity-cli/conversations/` ほか | 会話の履歴 |
| `antigravity-cli/cache/last_conversations.json` | `--continue` が引く、フォルダごとの直近の会話 |
| `config/mcp_config.json` | MCP サーバの登録 |
| `config/hooks.json` / `config/plugins/` | フック、プラグイン |

`agy` 本体は永続化しない。自動更新の結果はコンテナを作り直すと失われるが、
イメージ側のバージョンから再度更新される。

## 一覧に出る名前

初回の起動時に `denv-agy-swift-falcon` のような名前が自動で付き、以後は同じ名前が使われる。
変えるときは、止めてから `~/.gemini/config/config.json` の `userSettings` の中を書き換える。

```json
{
  "userSettings": {
    "cliRemoteControlHostname": "denv-agy"
  }
}
```

仕事用アカウント（Gemini Team / Google Workspace）では Remote Control が既定で無効になっており、
管理者による有効化が要る。Gemini Enterprise では利用できない。

## 許可の確認を減らす

`~/.gemini/antigravity-cli/settings.json` に書く。常駐側にも適用される。

```json
{
  "agentMode": "accept-edits",
  "permissions": {
    "allow": ["command(*)"],
    "ask": ["command(docker)", "command(rm)", "command(git push)"]
  }
}
```

- `accept-edits` はファイルの編集だけを自動で許可する。コマンドは `permissions` で決まる。
- `ask` はコマンドの先頭で判定するため、書き方次第ですり抜ける。うっかり防止と考えること。
  このコンテナはホストの docker を操作できるので、`allow` を広げるときは注意する。
- `auto` モードは使えない。必須のサンドボックスをコンテナ内では作れず、既定のモードに戻る。

## denv-claudecode のイメージに同居させる

コンテナのイメージを1つにまとめたい場合は、Dockerfile の agy のインストールと
`.gemini` のマウントを denv-claudecode 側へ足し、`compose.yaml` に常駐用のサービスを加える。
claude のコンテナとは別に動くので、作り直しても claude のセッションには影響しない。

```yaml
  agy:
    extends:
      file: compose.base.yaml
      service: denv-claudecode
    hostname: denv-agy
    restart: unless-stopped
    command: ["agy", "remote-control", "serve"]
```

## Gemini API キーで使う場合

`~/.gemini/antigravity-cli/settings.json` に `"modelProvider": "gemini"` を書き、
`compose.yaml` の `environment` で `GEMINI_API_KEY` を渡す（値は `.env` に置く）。
環境変数だけでは有効にならない。

**API キーでは Remote Control を使えない。** `compose.yaml` の `command` を
`["sleep", "infinity"]` に変え、[booth](../../tools/booth/README_ja.md) などでコンテナの中の `agy` を起こして使う。
