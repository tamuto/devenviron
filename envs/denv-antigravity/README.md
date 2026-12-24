# denv-antigravity

Google の [Antigravity CLI](https://antigravity.google/product/antigravity-cli/)（`agy`）を動かすための環境。

構成は [denv-claudecode](../denv-claudecode/README.md) と同じで、**コンテナは待機するだけ、
セッションは [booth](../../tools/booth/README_ja.md) が中の tmux に作る。**
`WORKSPACES_ROOT` や `.env`、AWS 認証情報の分け方、コンテナ内からの docker 利用など、
共通する事項は denv-claudecode の README を参照。ここには異なる点だけを書く。

denv-claudecode とは compose プロジェクトもイメージも別なので、同時に動かしてよい。
コンテナを分けず denv-claudecode に agy を同居させることもできる（booth 0.10.0 以降）。
その場合は Dockerfile の agy のインストールと `.gemini` のマウントを denv-claudecode 側へ足し、
booth のターゲットには denv-claudecode と同じ `compose_file` と `service` を書く。

## セットアップ

### 1. 設定の置き場所をホスト側に用意する

`setup.sh` を実行済みでも、`.gemini` が無ければ作っておく。

```bash
denv=$WORKSPACES_ROOT/.devcontainer/denv

mkdir -p $denv/.gemini $denv/.ssh $denv/.aws-agent $denv/.config/git
touch $denv/.aws-agent/config $denv/.aws-agent/credentials
touch $denv/.config/git/config $denv/.config/git/credentials $denv/.npmrc
```

### 2. ビルドして起こす

```bash
docker compose build
docker compose up -d
```

### 3. booth にターゲットを追加する

`~/.config/booth/booth.toml` に足す。`command` をターゲット側に書くことで、
denv-claudecode では `claude`、こちらでは `agy` が起きるようになる。

```toml
[targets.agy]
compose_file = "/root/workspaces/.devcontainer/denv-antigravity"
service = "denv"
command = "agy --remote-control"
```

ターゲットが2つになるので、`[defaults].target` で既定を決めておく。
常に agy で開くプロジェクトは、booth 側にターゲットを書けば `-t` を省ける。

```toml
[booths.myproject]
target = "agy"
```

### 4. 初回のログイン

```bash
pnpx @infodb/booth open myproject -t agy --attach
```

画面の指示に沿って、ログイン・初期設定・フォルダの信頼を続けて済ませる。
ログインは表示された URL を手元のブラウザで開き、得られたコードを貼り付ける。
終わったら `Ctrl-b d` でデタッチする。

- **ログインと初期設定は一度だけでよい。** 初期設定にはデータ提供への同意の項目がある。
  チェックは任意で、外したまま進められる。
- **フォルダの信頼はディレクトリごとに必要。** 親フォルダを承認済みでも引き継がれない。
  承認待ちで止まっていれば booth が報告する。

以降は `booth open myproject -t agy` で、前回の会話の続きから始まる。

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

## Remote Control

`agy --remote-control` で起こしたセッションは
[antigravity.google.com](https://antigravity.google.com) や Antigravity Mobile から操作できる。

- 仕事用アカウント（Gemini Team / Google Workspace）では既定で無効。管理者による有効化が要る。
  Gemini Enterprise では利用できない。
- インスタンス名は `<hostname>-swift-falcon` のように agy が自動で付ける。
  Claude Code と違い、booth 名を渡すことはできない。
- 常駐デーモンの `agy remote-control start` は systemd を前提とするため、このコンテナでは使わない。

使わない場合は、booth の `command` を `"agy"` にする。

## Gemini API キーで使う場合

`~/.gemini/antigravity-cli/settings.json` に `"modelProvider": "gemini"` を書き、
`compose.yaml` の `environment` で `GEMINI_API_KEY` を渡す（値は `.env` に置く）。
環境変数だけでは有効にならない。

**API キーでは Remote Control を使えない。** `--remote-control` を付けると agy が起動直後に
終了するため、booth の `command` を `"agy"` にすること。
