# denv-codex

Codex CLI を動かす環境。
devenviron をベースに、VSCode devcontainer や `denv-claudecode` と同じ開発ツール・
認証情報を利用できるようにしている。

コンテナは待機するだけで、Codex は必要なときに起こす。
起こし方は2通りある。

- `docker compose exec` で直接起動する(対話UIがそのまま手元のターミナルに出る)
- [booth](../../tools/booth/) で中の tmux に起こし、後から `attach` / `send` する

以前は `codex remote-control` を常駐させてモバイルから操作する構成だったが、廃止した。
remote-control は experimental のうえ仕様の変更が続き、公式のペアリング手順も
ChatGPT デスクトップアプリ前提で、コンテナでの運用が文書化されていないため。

## 同梱しているもの

- **Codex standalone** … 公式installerで導入。ビルド時点の最新版。
- **Serena** … セマンティックなコード検索・編集を提供するMCP server。

Codex本体、プロジェクト設定、実行時の状態は次のように分離する。

| 対象 | 保存場所 |
| --- | --- |
| standalone本体 | イメージ内の`/root/.codex/packages` |
| 環境共通の設定とMCP | イメージ内の`/etc/codex/config.toml` |
| プロジェクト固有MCP | 各リポジトリの`.codex/config.toml` |
| プロジェクト固有skills | 各リポジトリの`.agents/skills` |
| 認証・セッション履歴 | `codex-state` named volume |

実行時は`CODEX_HOME=/var/lib/codex`としている。`codex-state`には認証とセッション履歴など、
Codexが管理する状態だけが保存される。

## 前提

- DockerとDocker Composeが利用できること
- Codexを利用できるChatGPTアカウント
- `WORKSPACES_ROOT`以下に開発対象のリポジトリがあること

## セットアップ

### 1. ワークスペースと共通設定を用意する

未指定時の`WORKSPACES_ROOT`は`/root/workspaces`。

```bash
export WORKSPACES_ROOT=/root/workspaces
denv=$WORKSPACES_ROOT/.devcontainer/denv

mkdir -p $denv/.ssh $denv/.aws $denv/.config/git
touch $denv/.config/git/config $denv/.config/git/credentials $denv/.npmrc
```

devenvironの`setup.sh`を実行済みなら、これらは作成済みになる。
Codex用のホストディレクトリを事前作成する必要はない。

### 2. Compose定義を作る

```bash
cp docker-compose.yaml.sample docker-compose.yaml
```

### 3. イメージをビルドして起動する

```bash
docker compose build
docker compose up -d
```

Jetsonでbuild中の名前解決に失敗する場合は次のようにする。

```bash
DENV_BUILD_NETWORK=host docker compose build
```

### 4. Codexへログインする

初回だけdevice authenticationを行う。

```bash
docker compose exec codex codex login --device-auth
docker compose exec codex codex login status
```

認証情報は`codex-state`へ保存される。

### 5. プロジェクト設定を追加する（任意）

環境共通のSerenaはイメージ側で登録済み。確認は次のコマンドで行う。

```bash
docker compose exec codex codex mcp list
```

プロジェクト固有のMCPは、対象リポジトリの`.codex/config.toml`へ追加する。
Codexは信頼済みプロジェクトの設定だけを読み込む。

```toml
[mcp_servers.project_tool]
command = "project-tool"
args = ["mcp"]
env_vars = ["PROJECT_TOOL_TOKEN"]
```

HTTP MCPのtokenも値をcommitせず、環境変数名だけを設定する。

```toml
[mcp_servers.project_api]
url = "https://example.com/mcp"
bearer_token_env_var = "PROJECT_API_TOKEN"
```

プロジェクト固有のskillは`.agents/skills/<skill-name>/SKILL.md`、
Codexへのリポジトリ共通指示は`AGENTS.md`へ置く。

## 使い方

### 直接起動する

作業するプロジェクトを`-w`で指定して起動する。

```bash
docker compose exec -w /workspaces/myproject codex codex

# 前回の会話を続ける
docker compose exec -w /workspaces/myproject codex codex resume --last
```

複数のプロジェクトで同時に起動してよい。セッションは別々に記録される。

### booth で起こす

booth のターゲットにこの環境を加え、起動するコマンドを`codex`にする。
booth の`--continue`は Claude Code 用のため、`continue = false`とする。

```toml
[targets.codex]
compose_file = "/workspaces/.devcontainer/denv-codex/docker-compose.yaml"
service = "codex"

[booths.myproject]
target = "codex"
command = "codex"
continue = false
```

```bash
booth open myproject
booth attach myproject
```

`booth status`は Claude Code 以外の状態を判定できないため`unknown`になる。

## 日常操作

```bash
docker compose ps
docker compose down      # 停止(volumeは残る)
```

Codexの恒久的な更新はイメージを再buildして行う。
コンテナ内の`codex update`で更新したstandalone packageは、コンテナを作り直すと
イメージ内のバージョンへ戻る。

## 注意事項

### Codexのサンドボックスは使っていない

Codex はコマンドを bubblewrap のサンドボックス内で実行するが、これはコンテナ内では動かない。
Docker の既定ではユーザー名前空間を作れず、`bwrap: No permissions to create a new namespace`
で失敗してコマンドを一切実行できなくなる。

このため`/etc/codex/config.toml`で`sandbox_mode = "danger-full-access"`とし、
コンテナ自体を隔離の境界としている。`codex doctor`ではこの状態が
`filesystem unrestricted`と表示される。

ただし、このコンテナは`/workspaces`全体とホストの`docker.sock`をマウントしている。
docker.sock はホストのroot権限に等しい（[docs/docker.md](../../docs/docker.md)）。
承認の扱い（`approval_policy`）は既定のままとし、操作の確認は人が行う前提である。
承認なしで動かす設定にする場合は、この点を理解した上で行うこと。

### 設定の配置

環境共通設定は`config.toml`をDockerfileから`/etc/codex/config.toml`へ配置している。
Serenaをすべてのプロジェクトから利用できるのはこの設定による。

プロジェクト固有MCPを`codex mcp add`でユーザー設定へ追加すると、
`codex-state`内の設定に閉じてリポジトリから再現できなくなる。
共有すべきMCPは`.codex/config.toml`を直接編集する。

`docker compose down -v`を実行すると、認証とセッション履歴も削除される。

### コンテナ内からのDocker利用

ホストの`/var/run/docker.sock`をmountしているため、コンテナ内のDocker CLIは
ホストdaemonを操作する。`-v`のパスはホスト基準であり、`/workspaces`に対応する
ホスト側パスは`$DENV_HOST_WORKSPACES`で参照できる。

詳細と権限上の注意は[docs/docker.md](../../docs/docker.md)を参照。

### Codexの公開仕様について

standaloneの導入方法は
[OpenAI公式のCodex CLIドキュメント](https://developers.openai.com/codex/cli/)に従っている。
プロジェクト設定、MCP、skills、認証については次を参照する。

- [Config basics](https://developers.openai.com/codex/config-basic)
- [MCP](https://developers.openai.com/codex/mcp)
- [Build skills](https://developers.openai.com/codex/skills)
- [Authentication](https://developers.openai.com/codex/auth)
