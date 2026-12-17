# Runtimes

- 軽量ランタイムイメージ
- **位置づけ**: 別プロジェクトへ提供するための補助的なツール群。
  正式な配布環境は`envs/`配下（devcontainer / denv-claudecode）であり、こことは扱いが異なる。
  こちらはドキュメントを整備したサポート対象の成果物ではない。
- `latest`タグは付与しない。ビルド時期で中身が変わるため、指す実体が不定になる。

| イメージ | 用途 |
| --- | --- |
| [`nodeoras`](./nodeoras/) | CI/CDのランタイム。node / pnpm、oras、crane、AWS CLI、python の配布系ツール |
| [`go`](./go/) | CI/CDのランタイム、または`COPY --from`で Go を取り込む元 |
| [`rust`](./rust/) | CI/CDのランタイム、または`COPY --from`で Rust を取り込む元 |

## ビルド

```bash
./build.sh folder tag
```

`docker.io/tamuto/<folder>:<tag>`としてビルドされる。
`go` / `rust` は、ビルド時点の最新の stable が入る。
タグには中身のツールチェーンのバージョン（例 `1.27.5`）を付けると、何が入っているかが分かる。

## 言語のツールチェーンを取り込む（go / rust）

`go` / `rust` は、ツールチェーンを少数のディレクトリに収めている。
devenviron の派生イメージなど、他の Dockerfile へ`COPY --from`で取り込める。
ENV はコピーされないため、取り込む側で同じ値を設定すること。

```dockerfile
FROM tamuto/devenviron:<version>

# Go
COPY --from=tamuto/go:<tag> /usr/local/go /usr/local/go
ENV GOPATH=/root/go \
    PATH="/usr/local/go/bin:/root/go/bin:${PATH}"

# Rust
COPY --from=tamuto/rust:<tag> /usr/local/rustup /usr/local/rustup
COPY --from=tamuto/rust:<tag> /usr/local/cargo /usr/local/cargo
ENV RUSTUP_HOME=/usr/local/rustup \
    CARGO_HOME=/usr/local/cargo \
    PATH="/usr/local/cargo/bin:${PATH}"
```

- Rust はリンクに`cc`を使う。devenviron は`build-essential`を含むため追加は要らない。
- 依存の取得物（Go の`/root/go/pkg/mod`、Rust の`/usr/local/cargo/registry`）は、
  コンテナを作り直すたびに取り直しになる。残したい場合は名前付きボリュームに置く。
  Rust は`CARGO_HOME`ごとボリュームにするとツールチェーンが隠れるため、`registry`と`git`だけを分ける。
- エディタ連携の道具（gopls、rust-analyzer）は含めていない。
  VSCode の拡張は無ければ自分で取得する。

## 実行

- devcontainer.jsonのマウントを前提に必要なパスへ変更する
- 実行するイメージやコマンドは各自調整する

```bash
export WORKSPACES_ROOT=/root/workspaces
docker run --rm -d \
  -v $WORKSPACES_ROOT:/workspaces \
  -v $WORKSPACES_ROOT/.devcontainer/denv/.ssh:/root/.ssh \
  -v $WORKSPACES_ROOT/.devcontainer/denv/.aws:/root/.aws \
  -v $WORKSPACES_ROOT/.devcontainer/denv/.npmrc:/root/.npmrc \
  -v $WORKSPACES_ROOT/.devcontainer/denv/.config:/root/.config \
  <image>:<tag> \
  <command>
```

### MCPサーバ利用時

- 以下はWSL2経由でDocker起動時の場合。
- マウントするボリュームは各自調整。
- `docker run ...`の部分は1行で書く必要がある

```json
    "my-test": {
      "command": "wsl.exe",
      "args": [
        "-e",
        "bash",
        "-l",
        "-c",
        "docker run --rm -i -v /root/workspaces:/workspaces <image>:<tag> <command>
      ]
    }
```
