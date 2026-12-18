# Runtimes

- 軽量ランタイムイメージ
- **位置づけ**: 個人がローカルで使うランタイムを用意するための補助的なツール群。
  正式な配布環境は`envs/`配下（devcontainer / denv-claudecode）であり、こことは扱いが異なる。
  こちらはドキュメントを整備したサポート対象の成果物ではない。
- 基本はローカルでビルドして使い、レジストリへは公開しない。
  例外は CI/CD で使う`nodeoras`で、これだけを公開している。
- 公開するイメージには`latest`タグを付与しない。ビルド時期で中身が変わるため、指す実体が不定になる。
  ローカルだけで使うイメージは`latest`でよい（手元のイメージを作り直せば、参照先も新しくなる）。

| イメージ | 用途 |
| --- | --- |
| [`nodeoras`](./nodeoras/) | CI/CDのランタイム（公開）。node / pnpm、oras、crane、AWS CLI、python の配布系ツール |
| [`go`](./go/) | `COPY --from`で Go を取り込む元（ローカルのみ） |
| [`rust`](./rust/) | `COPY --from`で Rust を取り込む元（ローカルのみ） |

## ビルド

```bash
./build.sh folder tag
```

`docker.io/tamuto/<folder>:<tag>`としてビルドされる。
`go` / `rust` は、ビルド時点の最新の stable が入る。

```bash
./build.sh go latest
./build.sh rust latest
```

## 言語のツールチェーンを取り込む（go / rust）

`go` / `rust` は、ツールチェーンを少数のディレクトリに収めている。
devenviron の派生イメージなど、他の Dockerfile へ`COPY --from`で取り込める。
ENV はコピーされないため、取り込む側で同じ値を設定すること。
手元のイメージを参照するため、Go / Rust を新しくしたいときは先に`./build.sh`で作り直す。
公開していないため、`docker build --pull`（`docker compose build --pull`）で取り込む側をビルドすると、
レジストリから取得しようとして失敗する。`--pull`は付けないこと。

```dockerfile
FROM tamuto/devenviron:<version>

# Go
COPY --from=tamuto/go:latest /usr/local/go /usr/local/go
ENV GOPATH=/root/go \
    PATH="/usr/local/go/bin:/root/go/bin:${PATH}"

# Rust
COPY --from=tamuto/rust:latest /usr/local/rustup /usr/local/rustup
COPY --from=tamuto/rust:latest /usr/local/cargo /usr/local/cargo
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
