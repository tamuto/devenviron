# denv-rust

devenviron を土台にした Rust 開発用の devcontainer（サンプル）。

ベースイメージには Rust を入れていない。使わない環境までイメージが大きくなるのを避けるためで、
必要なプロジェクトだけがこの派生イメージを使う。
レイヤーはベースイメージと共有されるため、増えるのは Rust の分だけである。

## 導入されるもの

rustup でビルド時点の最新の stable を導入する（profile は minimal に rustfmt / clippy / rust-src を追加）。
バージョンは固定しない。**イメージをビルドした時点の最新版**が入る。

## 使い方

`setup.sh` で `.devcontainer/denv/` を用意した後、この2ファイルを
ワークスペースの `.devcontainer/denv-rust/` に置く。

```sh
mkdir -p .devcontainer/denv-rust
wget -P .devcontainer/denv-rust --header='Accept: application/vnd.github.raw' https://api.github.com/repos/tamuto/devenviron/contents/envs/denv-rust/devcontainer.json
wget -P .devcontainer/denv-rust --header='Accept: application/vnd.github.raw' https://api.github.com/repos/tamuto/devenviron/contents/envs/denv-rust/Dockerfile
```

`.devcontainer/` 配下に設定が複数あると、VSCode の `Reopen in Container` で
どれを使うか選べる。認証情報などのマウントは `envs/devcontainer` と同じであり、
`.devcontainer/denv/` の実体を共有する。

## キャッシュ

依存の取得物はイメージに含めず、名前付きボリュームに置いている。
コンテナを作り直しても再取得にならない。

| ボリューム | マウント先 | 内容 |
| --- | --- | --- |
| `denv-rust-cargo-registry` | `/usr/local/cargo/registry` | 依存クレートの取得物 |
| `denv-rust-cargo-git` | `/usr/local/cargo/git` | git 依存の取得物 |

ビルド成果物の `target/` はワークスペース内に作られるため、イメージには含まれない。

## 更新

ツールチェーンを新しくするには、イメージを再ビルドする
（VSCode の `Rebuild Container`）。rustup の stable が新しくなっていれば、それが入る。
